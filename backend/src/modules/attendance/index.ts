export { AttendanceModule } from './attendance.module';
export { AttendanceFacade } from './application/attendance.facade';
export { AttendanceEvents, type RegularizationEvent } from './events';
export { classify, isLate } from './domain/attendance-rules';
