import { AdminReports } from '@/components/moderation/AdminReports';
export const dynamic='force-dynamic';
export default function Page({params}:{params:{id:string}}){return <AdminReports id={params.id}/>;}
