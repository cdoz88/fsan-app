import DraftBoardApp from '../../../components/dno-draft/DraftBoardApp';

export default async function DnoDraftSlugPage({ params }) {
  const resolvedParams = await params;
  return <DraftBoardApp initialSlug={resolvedParams?.slug || null} />;
}