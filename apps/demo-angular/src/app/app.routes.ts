import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard/dashboard';
import { ProfileComponent } from './profile/profile';

export const routes: Routes = [
  { path: '', component: DashboardComponent },
  { path: 'profile', component: ProfileComponent },
];
