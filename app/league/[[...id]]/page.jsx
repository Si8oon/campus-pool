import League from '../../../components/League';
export const metadata = { title: 'League · Campus Pool' };
export default async function Page({ params, searchParams }) {
  return <League id={(await params).id?.[0]} invite={(await searchParams).invite} />;
}