'use client';

import { useState, useEffect } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  COLLECTIONS,
  DEFAULT_BRAND_SETTINGS,
  createStarterBoard,
  slugify,
} from './draftUtils';
import LiveBoardRenderer from './LiveBoardRenderer';

export default function DirectBoardViewer({ slug }) {
  const [board, setBoard] = useState(null);
  const [brandSettings, setBrandSettings] = useState(DEFAULT_BRAND_SETTINGS);

  useEffect(() => {
    const cleanSlug = slugify(slug, '');
    const unsubBoards = onSnapshot(collection(db, COLLECTIONS.BOARDS), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const match = list.find((b) => b.slug === cleanSlug || b.id === cleanSlug);
      setBoard(match || list[0] || createStarterBoard());
    });

    const unsubBrand = onSnapshot(
      doc(db, COLLECTIONS.CONFIG, COLLECTIONS.GLOBAL_BRAND_DOC),
      (snap) => {
        if (snap.exists()) {
          setBrandSettings((prev) => ({ ...prev, ...snap.data() }));
        }
      }
    );

    return () => {
      unsubBoards();
      unsubBrand();
    };
  }, [slug]);

  if (!board) {
    return <div className="min-h-screen bg-[#080c14]" />;
  }

  return <LiveBoardRenderer board={board} brandSettings={brandSettings} />;
}