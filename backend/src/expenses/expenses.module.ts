import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module';
import { DailyPaymentsService } from './daily-payments.service';
import { EmployeesService } from './employees.service';
import {
  DailyPaymentsController,
  EmployeesController,
  ExpensesController,
} from './expenses.controllers';
import { ExpensesService } from './expenses.service';
import { ResultsService } from './results.service';

@Module({
  imports: [DashboardModule],
  controllers: [
    EmployeesController,
    ExpensesController,
    DailyPaymentsController,
  ],
  providers: [
    EmployeesService,
    ExpensesService,
    ResultsService,
    DailyPaymentsService,
  ],
})
export class ExpensesModule {}
