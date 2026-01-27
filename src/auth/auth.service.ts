import * as bcrypt from 'bcrypt';
import { PrismaClient } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  Status,
  UserRole,
} from 'src/types';

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) { }

  async generateOrgSlug(tx: PrismaClient, name: string) {
    const baseSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-');

    let slug = baseSlug;
    let counter: number = 1;

    while (
      await tx.organization.findUnique({
        where: { slug },
      })
    ) {
      slug = `${baseSlug}-${counter++}`;
    }

    return slug;
  }

  async signup(dto: CreateUserDto) {
    const { email, password, firstName, lastName, orgName } = dto;
    const existingUser = await this.prisma.user.findUnique({
      where: { email: email },
    });

    if (existingUser) {
      throw new UnauthorizedException('Email already in use');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await this.prisma.$transaction(async (tx: PrismaClient) => {
      const slug = await this.generateOrgSlug(tx, orgName);
      const organization = await tx.organization.create({
        data: {
          name: orgName,
          slug,
        },
      });

      const newUser = await tx.user.create({
        data: {
          email,
          hashedPassword,
          firstName,
          lastName,
        },
      });

      const membership = await tx.membership.create({
        data: {
          userId: newUser.id,
          organizationId: organization.id,
          role: UserRole.SUPER_ADMIN,
          status: Status.ACTIVE,
        },
      });

      const payload = {
        sub: newUser.id,
        membershipId: membership.id,
        orgId: organization.id,
        role: UserRole.SUPER_ADMIN,
      };
      const token = await this.jwtService.signAsync(payload);

      return {
        id: newUser.id,
        email: newUser.email,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        role: UserRole.SUPER_ADMIN,
        status: Status.ACTIVE,
        organization: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
        },
        accessToken: token,
      };
    });
    return user;
  }

  async login(dto: LoginDto) {
    const { email, password, membershipId } = dto;
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { email },
    });

    const membership = await this.prisma.membership.findUniqueOrThrow({
      where: { id: membershipId },
    });
    if (membership.status !== Status.ACTIVE) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.hashedPassword) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.hashedPassword);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: user.id,
      membershipId: membership.id,
      organizationId: membership.organizationId,
      role: membership.role,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    const { hashedPassword, ...cleanedUser } = user;

    return {
      accessToken,
      cleanedUser,
      membership,
    };
  }
}
