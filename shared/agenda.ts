export type AppointmentEvent = {
  at: string;
  byId: string;
  byName: string;
  action: 'created' | 'rescheduled' | 'cancelled' | 'arrived';
  startsAt: string;
  reason: string;
};

export type Appointment = {
  id: string;
  vehicleId: string;
  startsAt: string;
  reason: string;
  status: 'scheduled' | 'cancelled' | 'arrived';
  version: number;
  jobId?: string;
  /** Internal origin of an explicitly requested reminder appointment, for exact replay. */
  sourceReminder?:{jobId:string;revision:number};
  history: AppointmentEvent[];
};
