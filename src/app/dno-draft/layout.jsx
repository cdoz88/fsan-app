export const metadata = {
  title: 'Live Draft Board | Draft Night Out',
  description: 'Real-time custom-branded fantasy football draft board.',
};

export default function DnoDraftLayout({ children }) {
  return (
    <div className="min-h-screen w-full bg-[#090d16] text-slate-100 overflow-x-hidden">
      {children}
    </div>
  );
}