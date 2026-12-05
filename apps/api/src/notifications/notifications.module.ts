import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InteractionEventsService } from './interaction-events.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [InteractionEventsService, NotificationsGateway, NotificationsService],
  exports: [InteractionEventsService, NotificationsGateway, NotificationsService],
})
export class NotificationsModule {}
