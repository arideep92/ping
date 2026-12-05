import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { CryptoService } from './crypto.service';

@Module({
  imports: [EmailModule],
  controllers: [AuthController],
  providers: [AuthService, CryptoService, AuthGuard],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
