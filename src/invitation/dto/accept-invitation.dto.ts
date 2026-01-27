import {
  IsOptional,
  IsString,
} from 'class-validator';

export class AcceptInvitationDto {
  @IsString()
  readonly token: string;

  @IsString()
  readonly password: string;

  @IsString()
  @IsOptional()
  readonly firstName: string;

  @IsString()
  @IsOptional()
  readonly lastName: string;
}
