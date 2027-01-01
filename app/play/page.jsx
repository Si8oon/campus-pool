import PoolGame from '../../components/PoolGame';
export default async function Page({ searchParams }) {
  const { mode = 'bot', level = '1', t = '0' } = await searchParams;
  return <PoolGame stake={Number(t) || 0} mode={mode} level={Math.min(3, Math.max(1, Number(level) || 1))} />;
}