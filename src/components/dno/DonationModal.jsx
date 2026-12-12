"use client";
import React, { useState, useEffect } from 'react';
import { X, HeartHandshake, Loader2, Building2 } from 'lucide-react';
import { useSession } from 'next-auth/react';

function getCharityReturnUrl() {
  if (typeof window === 'undefined') return 'https://draftnightout.com/?tab=charity';
  const isDnoDomain = window.location.hostname.toLowerCase().includes('draftnightout.com');
  const path = isDnoDomain ? '/?tab=charity' : '/dno?tab=charity';
  return `${window.location.origin}${path}`;
}

export default function DonationModal({
  onClose,
  charityName: propCharityName,
  modalHeading: propModalHeading,
  modalDescription: propModalDescription,
}) {
  const { status } = useSession();
  const [donationAmount, setDonationAmount] = useState(10);
  const [customAmount, setCustomAmount] = useState('');
  const [donorName, setDonorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const [charityName, setCharityName] = useState(propCharityName || 'Mission 22');
  const [heading, setHeading] = useState(propModalHeading || 'Support Mission 22');
  const [description, setDescription] = useState(
    propModalDescription ||
      '100% of this donation goes directly to supporting Veterans and their families.'
  );

  // If opened from another page without props passed in, fetch active charity labels automatically
  useEffect(() => {
    if (propCharityName && propModalHeading) return;
    fetch(`/api/scl?action=dno_get_site_content&t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        const c = json?.data?.charity;
        if (c) {
          if (c.org_name) setCharityName(c.org_name);
          if (c.modal_heading) setHeading(c.modal_heading);
          if (c.modal_description) setDescription(c.modal_description);
        }
      })
      .catch(() => {});
  }, [propCharityName, propModalHeading]);

  const isAuthenticated = status === 'authenticated';

  const executeDonationCheckout = async () => {
    const finalAmount = customAmount ? parseFloat(customAmount) : donationAmount;
    if (!finalAmount || finalAmount < 1) {
      alert('Please enter a valid donation amount of at least $1.');
      return;
    }

    const trimmedName = donorName.trim();
    const effectiveIsAnonymous = isAnonymous || (!isAuthenticated && trimmedName === '');

    setIsProcessing(true);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'dno_donation_only',
          donationAmount: finalAmount,
          donorName: effectiveIsAnonymous ? '' : trimmedName,
          charityName: charityName,
          isAnonymous: effectiveIsAnonymous,
          returnUrl: getCharityReturnUrl(),
        }),
      });

      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }
    } catch (err) {
      console.error('Stripe Checkout Error:', err);
      alert('Unable to initiate checkout. Please try again.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="bg-[#151515] p-8 rounded-3xl border border-gray-800 text-center text-white shadow-2xl w-full max-w-md relative overflow-hidden my-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-500 hover:text-white transition-colors p-2"
          disabled={isProcessing}
        >
          <X size={20} />
        </button>

        <div className="mx-auto w-12 h-12 bg-emerald-900/20 text-emerald-400 rounded-full flex items-center justify-center mb-4 border border-emerald-500/30">
          <HeartHandshake size={24} />
        </div>

        <h3 className="text-2xl font-black uppercase italic mb-2 tracking-tighter">{heading}</h3>
        <p className="text-sm text-gray-400 mb-6 leading-relaxed">{description}</p>

        <div className="flex flex-col gap-4">
          {/* Preset Buttons */}
          <div className="grid grid-cols-3 gap-2">
            {[5, 10, 25, 50, 100].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setDonationAmount(amt);
                  setCustomAmount('');
                }}
                disabled={isProcessing}
                className={`py-3 rounded-xl text-sm font-black transition-colors border ${
                  donationAmount === amt && !customAmount
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 border-transparent text-white shadow-lg'
                    : 'bg-[#111] border-gray-700 text-gray-400 hover:text-white hover:border-gray-500'
                }`}
              >
                ${amt}
              </button>
            ))}

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">
                $
              </span>
              <input
                type="number"
                placeholder="Other"
                value={customAmount}
                onChange={(e) => {
                  setCustomAmount(e.target.value);
                  setDonationAmount(0);
                }}
                disabled={isProcessing}
                className={`w-full h-full bg-[#111] border rounded-xl pl-7 pr-2 text-sm font-black transition-colors focus:outline-none focus:border-emerald-400 ${
                  customAmount ? 'border-emerald-500 text-white' : 'border-gray-700 text-gray-400'
                }`}
              />
            </div>
          </div>

          {/* Custom / Business Display Name Input */}
          {!isAnonymous && (
            <div className="text-left mt-1">
              <label className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5 px-1">
                <span className="flex items-center gap-1.5">
                  <Building2 size={12} className="text-emerald-400" /> Wall of Fame Display Name
                </span>
                <span className="text-gray-600 font-bold">
                  {isAuthenticated ? 'Optional' : 'Blank = Anonymous'}
                </span>
              </label>
              <input
                type="text"
                maxLength={60}
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                disabled={isProcessing}
                placeholder={
                  isAuthenticated
                    ? 'Business/custom name (leave blank for your username)'
                    : 'Your name, username, or business name...'
                }
                className="w-full bg-[#111] border border-gray-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white placeholder:text-gray-600 focus:outline-none transition-colors shadow-inner"
              />
            </div>
          )}

          {/* Anonymous Toggle */}
          <label className="flex items-start gap-3 cursor-pointer mt-1 group bg-[#111] p-3 rounded-xl border border-gray-800">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              disabled={isProcessing}
              className="mt-0.5 rounded border-gray-700 bg-[#181818] text-emerald-500 focus:ring-emerald-500 focus:ring-offset-gray-900"
            />
            <span className="text-xs font-medium text-gray-400 group-hover:text-gray-200 transition-colors text-left leading-tight">
              Keep my donation anonymous (Do not list a name or business on the public Wall of
              Fame).
            </span>
          </label>

          <button
            type="button"
            onClick={executeDonationCheckout}
            disabled={isProcessing}
            className="w-full mt-2 relative group p-[2px] rounded-xl bg-gradient-to-r from-emerald-400 to-teal-600 shadow-[0_0_15px_rgba(52,211,153,0.2)] transition-transform hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0"
          >
            <div className="bg-[#151515] group-hover:bg-transparent transition-colors rounded-[10px] px-4 py-3.5 flex items-center justify-center w-full text-white font-black uppercase tracking-widest text-xs">
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                `Donate $${customAmount || donationAmount}`
              )}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}