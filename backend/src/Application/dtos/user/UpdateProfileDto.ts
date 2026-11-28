import { IsString, MinLength, IsOptional, IsUrl, Matches } from 'class-validator';

export class UpdateProfileDto {
  @IsString()
  @MinLength(2, { message: 'Full name must be at least 2 characters' })
  fullName!: string;

  @IsOptional()
  @IsUrl({}, { message: 'Avatar URL must be a valid URL' })
  avatarUrl?: string;

  // A Tunisian mobile: exactly eight digits. Empty clears it.
  @IsOptional()
  @Matches(/^(\d{8})?$/, { message: 'Phone number must be exactly 8 digits' })
  phone?: string;
}
