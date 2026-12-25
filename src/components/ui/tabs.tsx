import type {ComponentProps} from 'react';
import {Tabs as BoardTabs,TabList,Tab,TabPanel} from '@/components/base/tabs/tabs';
/** Keep app value API while rendering BoardUI React Aria Tabs and actual tabpanel semantics. */
export function Tabs({value,onValueChange,...props}:Omit<ComponentProps<typeof BoardTabs>,'selectedKey'|'onSelectionChange'>&{value:string;onValueChange:(value:string)=>void}){
 return <BoardTabs selectedKey={value} onSelectionChange={value=>onValueChange(String(value))} {...props}/>;
}
export function TabsList(props:ComponentProps<typeof TabList>){return <TabList {...props}/>;}
export function TabsTrigger({value,...props}:Omit<ComponentProps<typeof Tab>,'id'>&{value:string}){return <Tab id={value} {...props}/>;}
export function TabsContent({value,...props}:Omit<ComponentProps<typeof TabPanel>,'id'>&{value:string}){return <TabPanel id={value} {...props}/>;}
