import PoolGame from '../../../components/PoolGame';
export default async function Page({ params }) {
  return <PoolGame gameId={(await params).id} />;
}
