import type {ReactNode} from 'react';
import './empty-state.css';

type Props={
  icon:ReactNode;
  title:ReactNode;
  description?:ReactNode;
  heading?:'h2'|'h3';
  className?:string;
  children?:ReactNode;
};

/** Shared presentation only. The feature decides why it is empty and what actions are available. */
export function EmptyState({icon,title,description,heading:Heading='h3',className='',children}:Props){
  return <div className={'empty-state'+(className?' '+className:'')}>
    {icon}
    <Heading>{title}</Heading>
    {description!=null&&<p>{description}</p>}
    {children!=null&&<div className="row empty-state-actions">{children}</div>}
  </div>;
}