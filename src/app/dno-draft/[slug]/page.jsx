import DirectBoardViewer from '../../../components/dno-draft/DirectBoardViewer';

export default async function DnoDraftSlugPage({ params }) {
  const resolvedParams = await params;
  return <DirectBoardViewer slug={resolvedParams?.slug || ''} />;
}