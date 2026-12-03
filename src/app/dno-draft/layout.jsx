export const metadata = {
  title: 'Draft Night Out | Live Draft Signage',
  description: 'Custom-branded fantasy football draft signage and control room.',
};

export default function DnoDraftLayout({ children }) {
  return (
    <div className="min-h-screen w-full bg-[#080c14] text-slate-100 overflow-x-hidden">
      {children}
    </div>
  );
}