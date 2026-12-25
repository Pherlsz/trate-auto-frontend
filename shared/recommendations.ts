/** Human-authored, internal suggestions. A recommendation is not an authorization. */
export const recommendationPriorities=['normal','attention'] as const;
export const recommendationStatuses=['open','deferred','resolved','dismissed'] as const;
export type RecommendationPriority=(typeof recommendationPriorities)[number];
export type RecommendationStatus=(typeof recommendationStatuses)[number];
export type RecommendationSource={kind:'refusedQuote';version:number;itemId:string};
export type RecommendationEvent={status:RecommendationStatus;at:string;by:string;byId:string;reason?:string;deferredUntil?:string;resolvedJobId?:string};
export type Recommendation={
 id:string;revision:number;vehicleId:string;sourceJobId:string;description:string;
 priority:RecommendationPriority;status:RecommendationStatus;catalogItemId?:string;qty?:number;
 source?:RecommendationSource;history:RecommendationEvent[];
};
export const isPendingRecommendation=(r:Recommendation)=>r.status==='open'||r.status==='deferred';
