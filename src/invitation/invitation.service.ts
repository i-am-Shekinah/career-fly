import * as bcrypt from 'bcrypt';
import { PrismaClient } from 'generated/prisma/client';
import { AcceptInvitationDto } from 'src/invitation/dto/accept-invitation.dto';
import { MailService } from 'src/mail/mail.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { Status, UserRole } from 'src/types';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { InviteUserDto } from './dto/invite-user.dto';

@Injectable()
export class InvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) { }

  async inviteUser(dto: InviteUserDto) {
    const {
      email,
      firstName,
      lastName,
      role,
      trackId,
      trackIds,
      organizationId,
      inviterId,
    } = dto;
    // Replace with actual inviter's user ID from context/session
    const inviterMembership = await this.prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: inviterId,
          organizationId: organizationId,
        },
      },
    });

    if (
      !inviterMembership ||
      (inviterMembership.role !== UserRole.SUPER_ADMIN &&
        inviterMembership.role !== UserRole.ADMIN)
    ) {
      throw new ForbiddenException('Only admins can invite');
    }

    return await this.prisma.$transaction(async (tx: PrismaClient) => {
      let user = await tx.user.findUnique({ where: { email } });

      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            firstName: firstName !== undefined ? firstName : '',
            lastName: lastName !== undefined ? lastName : '',
          },
        });
      }

      const membership = await this.prisma.membership.create({
        data: {
          userId: user.id,
          organizationId,
          role,
          status: Status.PENDING,
        },
      });

      if (role === UserRole.INTERN) {
        if (!trackId) {
          throw new BadRequestException('Track ID is required for interns');
        }
        await tx.intern.create({
          data: {
            membershipId: membership.id,
            trackId,
          },
        });
      }

      if (role === UserRole.SUPERVISOR) {
        if (!trackIds) {
          throw new BadRequestException(
            'At least one Track ID is required for supervisors',
          );
        }

        const supervisor = await tx.supervisor.create({
          data: {
            membershipId: membership.id,
          },
        });

        await tx.supervisorTrack.createMany({
          data: trackIds.map((trackId) => ({
            supervisorId: supervisor.id,
            trackId: trackId,
          })),
        });
      }

      const token = await this.jwtService.signAsync(
        {
          sub: membership.userId,
          membershipId: membership.id,
          organizationId: membership.organizationId,
          role: membership.role,
        },
        { expiresIn: '7d' },
      );

      await this.mailService.sendUserInvitation(
        user.email,
        user.firstName,
        user.lastName,
        token,
      );

      return { token, membership };
    });
  }

  async resendInvitation(userId: string, organizationId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    const membership = await this.prisma.membership.findUniqueOrThrow({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
    });

    if (membership.status === Status.ACTIVE) {
      throw new BadRequestException('User has already accepted the invitation');
    }

    const token = await this.jwtService.signAsync(
      {
        sub: membership.userId,
        membershipId: membership.id,
        organizationId: membership.organizationId,
        role: membership.role,
      },
      { expiresIn: '7d' },
    );

    await this.mailService.sendUserInvitation(
      user.email,
      user.firstName,
      user.lastName,
      token,
    );

    return {
      message: 'Invitation resent successfully',
      data: user,
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    const { token, password, firstName, lastName } = dto;
    let payload: { membershipId: string; email: string; expiresIn: string };

    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch (error) {
      throw new UnauthorizedException('Invalid or expired invitation token');
    }

    return await this.prisma.$transaction(async (tx: PrismaClient) => {
      let membership = await tx.membership.findUniqueOrThrow({
        where: { id: payload.membershipId },
      });

      if (membership.status === Status.ACTIVE) {
        throw new BadRequestException(
          'User has already accepted the invitation',
        );
      } else if (membership.status === Status.INACTIVE) {
        throw new BadRequestException(
          'A deleted user cannot accept an invitation',
        );
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      await tx.user.update({
        where: { id: membership.userId },
        data: {
          hashedPassword,
          firstName: firstName,
          lastName: lastName,
        },
      });

      await tx.membership.update({
        where: { id: payload.membershipId },
        data: {
          status: Status.ACTIVE,
        },
      });

      const jwt = await this.jwtService.signAsync({
        sub: membership.userId,
        membershipId: membership.id,
        organizationId: membership.organizationId,
        role: membership.role,
      });

      return jwt;
    });
  }
}
