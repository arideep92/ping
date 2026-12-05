import { Controller, Get } from '@nestjs/common';
import type { ApiSuccessResponse } from '@ping/shared';

@Controller()
export class AppController {
  @Get('health')
  health(): ApiSuccessResponse<{ status: string; service: string }> {
    return {
      success: true,
      data: {
        status: 'ok',
        service: 'ping-api',
      },
    };
  }
}
