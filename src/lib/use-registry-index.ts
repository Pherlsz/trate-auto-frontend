import {useMemo} from 'react';
import type {State} from '../../shared/domain.ts';
import {groupVisits} from './registry-search';

type RegistryCollections=Pick<State,'clients'|'vehicles'|'jobs'|'appointments'>;

/** Derived indexes only: state remains authoritative and each map follows its own collection. */
export function useRegistryIndex({clients,vehicles,jobs,appointments}:RegistryCollections){
 const owners=useMemo(()=>new Map(clients.map(c=>[c.id,c])),[clients]);
 const vehiclesById=useMemo(()=>new Map(vehicles.map(v=>[v.id,v])),[vehicles]);
 const visits=useMemo(()=>groupVisits(jobs),[jobs]);
 const scheduledByVehicle=useMemo(()=>new Map(appointments.filter(a=>a.status==='scheduled').map(a=>[a.vehicleId,a])),[appointments]);
 return useMemo(()=>({owners,vehiclesById,visits,scheduledByVehicle}),[owners,vehiclesById,visits,scheduledByVehicle]);
}
export type RegistryIndex=ReturnType<typeof useRegistryIndex>;
