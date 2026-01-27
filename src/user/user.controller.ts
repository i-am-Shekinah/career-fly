import { RolesGuard } from 'src/auth/guards/roles.guard';

import { Controller, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserService } from './user.service';

@Controller('user')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UserController {
  constructor(readonly userService: UserService) {}
}
