'use client';

import { useState, useEffect } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../../lib/firebase';
import {
  slugifyBoardName,
  extractSleeperDraftId,
  compressImageToDataUrl,
} from './draftUtils';
import {
  CloseIcon,
  PlusIcon,
  TrashIcon,
  CopyIcon,
  CheckIcon,
  UploadIcon,
  RefreshIcon,
} from './DraftIcons';

export default function SettingsDrawer({
  isOpen,
  onClose,
  boards,
  activeBoard,
  brandSettings,
  onSelectBoard,
  onSaveBoard,
  onCreateBoard,
  onDeleteBoard,
  onSaveBrandSettings,
  onForceRefreshSleeper,
  onSimulateDemoPick,
  onResetDemoPicks,
}) {
  const [boardForm, setBoardForm] = useState(null);
  const [brandForm, setBrandForm] = useState(brandSettings);
  const [copiedSlug, setCopiedSlug] = useState('');
  const [uploadingField, setUploadingField] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (activeBoard) {
      setBoardForm({ ...activeBoard });
    }
  }, [activeBoard]);

  useEffect(() => {
    setBrandForm({ ...brandSettings });
  }, [brandSettings]);

  if (!isOpen || !boardForm) return null;

  const getBoardFullUrl = (slug) => {
    if (typeof window === 'undefined') return `https://board.draftnightout.com/${slug}`;
    return `${window.location.origin}/${slug}`;
  };

  const handleCopyLink = async (slug) => {
    try {
      await navigator.clipboard.writeText(getBoardFullUrl(slug));
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(''), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleImageUpload = async (file, folder, onUrlReady) => {
    if (!file) return;
    setUploadingField(folder);
    try {
      const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`;
      const storageRef = ref(storage, `dno-draft/${folder}/${safeName}`);
      const snapshot = await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(snapshot.ref);
      onUrlReady(downloadUrl);
    } catch {
      // Fallback to compressed Data URL if Storage rules require auth
      const fallbackDataUrl = await compressImageToDataUrl(file, 600);
      onUrlReady(fallbackDataUrl);
    } finally {
      setUploadingField('');
    }
  };

  const handleBoardSubmit = async (e) => {
    e.preventDefault();
    const cleanSlug = slugifyBoardName(boardForm.slug || boardForm.title);
    const parsedDraftId = extractSleeperDraftId(boardForm.sleeperUrl);

    await onSaveBoard({
      ...boardForm,
      slug: cleanSlug,
      sleeperDraftId: parsedDraftId,
      updatedAt: Date.now(),
    });

    await onSaveBrandSettings(brandForm);
    setSaveMessage('Saved & synced to all screens!');
    setTimeout(() => setSaveMessage(''), 2500);
  };

  const isDemoMode = !extractSleeperDraftId(boardForm.sleeperUrl);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md overflow-y-auto p-4 md:p-8">
      <div className="max-w-6xl mx-auto bg-[#0f172a] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-black text-white tracking-tight">
              Draft Night Out — Board Studio & Settings
            </h2>
            <p className="text-xs text-slate-400">
              Changes sync live via Firestore across every TV opened to a board URL.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Sidebar: Board List */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 p-5 bg-slate-950/50 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Draft Boards ({boards.length})
              </span>
              <button
                type="button"
                onClick={onCreateBoard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                New Board
              </button>
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {boards.map((b) => {
                const isSelected = b.id === activeBoard?.id;
                return (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3 transition cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/95 border-amber-400/70'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                    onClick={() => onSelectBoard(b)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white truncate">
                        {b.title}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          b.sleeperDraftId
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-purple-500/20 text-purple-300'
                        }`}
                      >
                        {b.sleeperDraftId ? 'Sleeper' : 'Demo'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-mono truncate">/{b.slug}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyLink(b.slug);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold"
                      >
                        {copiedSlug === b.slug ? (
                          <>
                            <CheckIcon className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <CopyIcon className="w-3 h-3" />
                            Copy URL
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Demo Testing Controls */}
            {isDemoMode && (
              <div className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/30 space-y-2.5">
                <div className="text-xs font-bold text-purple-200 uppercase tracking-wider">
                  Demo Mode Controls
                </div>
                <p className="text-[11px] text-slate-400">
                  No Sleeper URL is connected on this board yet. Test the live pick spotlight animation below:
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onSimulateDemoPick}
                    className="flex-1 py-2 px-3 rounded-lg bg-purple-500 hover:bg-purple-400 text-slate-950 font-black text-xs transition"
                  >
                    + Simulate Pick
                  </button>
                  <button
                    type="button"
                    onClick={onResetDemoPicks}
                    className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </aside>

          {/* Right Form: Active Board + Global Host Branding */}
          <form onSubmit={handleBoardSubmit} className="lg:col-span-8 p-6 space-y-6">
            {/* Section 1: Active Board Details & URL */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-wider text-amber-400">
                  1. Active Board & Sleeper Connection
                </h3>
                {boards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteBoard(boardForm.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-rose-400 hover:text-rose-300"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    Delete Board
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Board / League Display Title
                  </label>
                  <input
                    type="text"
                    value={boardForm.title || ''}
                    onChange={(e) =>
                      setBoardForm({ ...boardForm, title: e.target.value })
                    }
                    placeholder="Main Stage VIP Draft"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Dedicated Board URL Slug
                  </label>
                  <div className="flex items-center rounded-lg bg-slate-900 border border-slate-700 overflow-hidden">
                    <span className="px-2.5 text-xs text-slate-500 font-mono select-none">
                      /
                    </span>
                    <input
                      type="text"
                      value={boardForm.slug || ''}
                      onChange={(e) =>
                        setBoardForm({
                          ...boardForm,
                          slug: slugifyBoardName(e.target.value),
                        })
                      }
                      placeholder="main-stage"
                      className="w-full bg-transparent py-2 pr-3 text-sm text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-300">
                    Sleeper Draft URL or Draft ID
                  </label>
                  {boardForm.sleeperDraftId && (
                    <button
                      type="button"
                      onClick={onForceRefreshSleeper}
                      className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold"
                    >
                      <RefreshIcon className="w-3 h-3" />
                      Force Re-Sync Now
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={boardForm.sleeperUrl || ''}
                  onChange={(e) =>
                    setBoardForm({
                      ...boardForm,
                      sleeperUrl: e.target.value,
                      sleeperDraftId: extractSleeperDraftId(e.target.value),
                    })
                  }
                  placeholder="https://sleeper.com/draft/nfl/112485920184920..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white font-mono focus:border-amber-400 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {extractSleeperDraftId(boardForm.sleeperUrl)
                    ? `Detected Sleeper Draft ID: ${extractSleeperDraftId(boardForm.sleeperUrl)}`
                    : 'Leave blank to run this board in interactive Demo Mode.'}
                </p>
              </div>
            </div>

            {/* Section 2: Per-Board Sponsor Branding */}
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-amber-400">
                2. Per-Board Sponsor Logo (Unique to {boardForm.title})
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Sponsor Name
                  </label>
                  <input
                    type="text"
                    value={boardForm.sponsorName || ''}
                    onChange={(e) =>
                      setBoardForm({ ...boardForm, sponsorName: e.target.value })
                    }
                    placeholder="e.g., Buffalo Wild Wings"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Sponsor Tagline
                  </label>
                  <input
                    type="text"
                    value={boardForm.sponsorTagline || ''}
                    onChange={(e) =>
                      setBoardForm({
                        ...boardForm,
                        sponsorTagline: e.target.value,
                      })
                    }
                    placeholder="Presented By"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <input
                  type="text"
                  value={boardForm.sponsorLogoUrl || ''}
                  onChange={(e) =>
                    setBoardForm({
                      ...boardForm,
                      sponsorLogoUrl: e.target.value,
                    })
                  }
                  placeholder="Paste sponsor logo URL or upload file..."
                  className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white cursor-pointer shrink-0">
                  <UploadIcon className="w-4 h-4" />
                  {uploadingField === 'sponsors' ? 'Uploading...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleImageUpload(
                        e.target.files?.[0],
                        'sponsors',
                        (url) => setBoardForm({ ...boardForm, sponsorLogoUrl: url })
                      )
                    }
                  />
                </label>
              </div>
            </div>

            {/* Section 3: Global Brand Logo & TV Preferences */}
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-sky-400">
                3. Global Host Brand Logo (Shared Across All Draft Boards)
              </h3>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <input
                  type="text"
                  value={brandForm.brandLogoUrl || ''}
                  onChange={(e) =>
                    setBrandForm({ ...brandForm, brandLogoUrl: e.target.value })
                  }
                  placeholder="/images/dno/DNO-Logo_Logo.webp"
                  className="flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white cursor-pointer shrink-0">
                  <UploadIcon className="w-4 h-4" />
                  {uploadingField === 'brand' ? 'Uploading...' : 'Upload Brand'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleImageUpload(e.target.files?.[0], 'brand', (url) =>
                        setBrandForm({ ...brandForm, brandLogoUrl: url })
                      )
                    }
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Global Brand Corner Placement
                  </label>
                  <select
                    value={brandForm.cornerPosition || 'bottom-right'}
                    onChange={(e) =>
                      setBrandForm({
                        ...brandForm,
                        cornerPosition: e.target.value,
                      })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="bottom-right">Bottom Right Corner</option>
                    <option value="bottom-left">Bottom Left Corner</option>
                    <option value="top-left">Top Left (Under Header)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    TV Slot Card Size
                  </label>
                  <select
                    value={brandForm.cardDensity || 'comfortable'}
                    onChange={(e) =>
                      setBrandForm({ ...brandForm, cardDensity: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="compact">Compact (Fits 16+ Rounds on 1080p)</option>
                    <option value="comfortable">Comfortable (Standard TV)</option>
                    <option value="spacious">Spacious (Large Cards)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Save Bar */}
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
              <span className="text-xs font-bold text-emerald-400">
                {saveMessage}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider shadow-lg shadow-amber-500/20"
                >
                  Save & Sync Board
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}