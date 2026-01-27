import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/roles.decorator';
import { AcceptInvitationDto } from 'src/invitation/dto/accept-invitation.dto';
import { UserRole } from 'src/types';

import {
  Body,
  Controller,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { InviteUserDto } from './dto/invite-user.dto';
import { InvitationService } from './invitation.service';

@ApiTags('Invitation')
@Controller('invitation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InvitationController {
  constructor(private readonly invitationService: InvitationService) { }

  @Post('accept-invitation')
  @ApiOperation({ summary: 'Accept an invitation' })
  async acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.invitationService.acceptInvitation(dto);
  }

  @Post('invite')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Invite a user to the system' })
  async inviteUser(@Body() inviteUserDto: InviteUserDto) {
    return this.invitationService.inviteUser(inviteUserDto);
  }

  @Post('resend-invitation')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resend an invitation email to a user' })
  async resendInvitation(
    @Param('userId') userId: string,
    @Param('organizationId') organizationId: string,
  ) {
    return this.invitationService.resendInvitation(userId, organizationId);
  }
}
