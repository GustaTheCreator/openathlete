import { ZodValidationPipe } from 'nestjs-zod';

import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { checkWorkoutExportDtoSchema } from '@openathlete/shared';
import type { CheckWorkoutExportDto } from '@openathlete/shared';

import { JwtUser, UserTypeGuard } from '../../auth';
import type { AuthUser } from '../../auth/decorators/user.decorator';
import { WorkoutExportCheckService } from '../workout-export-check.service';

@ApiTags('workout-export')
@Controller('workout-export')
export class WorkoutExportController {
  constructor(private readonly checkService: WorkoutExportCheckService) {}

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Post('check')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Check a planned workout against the athlete devices',
    description:
      'Builds what each device with workout export enabled would receive, without saving or sending anything',
  })
  @ApiResponse({ status: 200, description: 'One result per device' })
  @ApiResponse({ status: 400, description: 'Invalid workout' })
  @ApiResponse({ status: 403, description: 'No access to this athlete' })
  @ApiResponse({ status: 404, description: 'Athlete not found' })
  check(
    @JwtUser() user: AuthUser,
    @Body(new ZodValidationPipe(checkWorkoutExportDtoSchema))
    body: CheckWorkoutExportDto,
  ) {
    return this.checkService.check(user, body);
  }
}
