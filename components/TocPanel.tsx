'use client';

import { useEffect, useState } from 'react';
import { BookLayout, pageToSpread } from '@/lib/book/layout';
import { OutlineItem } from '@/lib/pdf/loadDocument';

export interface TocPanelProps {
  outline: OutlineItem[];
  layout: BookLayout;
  currentSpread: number;
  isOpen: boolean;
  onClose: () => void;
  onJumpToSpread: (targetSpread: number) => void;
}

interface TocItemProps {
  item: OutlineItem;
  layout: BookLayout;
  currentSpread: number;
  depth: number;
  onSelect: (targetSpread: number) => void;
}

function TocItemView({ item, layout, currentSpread, depth, onSelect }: TocItemProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const hasChildren = item.children && item.children.length > 0;
  const targetSpread = item.pageIndex !== null ? pageToSpread(layout, item.pageIndex + 1) : null;
  const isCurrent = targetSpread !== null && targetSpread === currentSpread;

  return (
    <div className="flex flex-col">
      <div
        className={`flex items-center gap-1.5 py-1.5 px-2 rounded-lg transition-colors group ${
          isCurrent
            ? 'bg-[#8B5E3C]/10 text-[#8B5E3C] font-semibold'
            : 'hover:bg-stone-200/60 text-stone-700'
        }`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        {/* Collapsible toggle chevron */}
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            aria-label={isExpanded ? 'Collapse section' : 'Expand section'}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-stone-300/60 text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
          >
            <svg
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isExpanded ? 'rotate-90' : 'rotate-0'
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        {/* Title Jump Button */}
        {targetSpread !== null ? (
          <button
            type="button"
            onClick={() => onSelect(targetSpread)}
            className="flex-1 text-left text-xs truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] rounded px-1 py-0.5 cursor-pointer"
            title={`${item.title}${item.pageIndex !== null ? ` (Page ${item.pageIndex + 1})` : ''}`}
          >
            <span className="truncate">{item.title || 'Untitled'}</span>
          </button>
        ) : (
          <span
            className="flex-1 text-left text-xs truncate text-stone-400 cursor-default px-1 py-0.5"
            title={item.title}
          >
            {item.title || 'Untitled'}
          </span>
        )}

        {/* Page indicator badge */}
        {item.pageIndex !== null && (
          <span className="text-[10px] font-mono text-stone-400 group-hover:text-stone-600 ml-1 shrink-0">
            {item.pageIndex + 1}
          </span>
        )}
      </div>

      {/* Nested Children */}
      {hasChildren && isExpanded && (
        <div className="flex flex-col">
          {item.children.map((child, idx) => (
            <TocItemView
              key={`${child.title}-${child.pageIndex}-${idx}`}
              item={child}
              layout={layout}
              currentSpread={currentSpread}
              depth={depth + 1}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TocPanel({
  outline,
  layout,
  currentSpread,
  isOpen,
  onClose,
  onJumpToSpread,
}: TocPanelProps) {
  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSelect = (targetSpread: number) => {
    onJumpToSpread(targetSpread);
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity duration-300 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Drawer */}
      <aside
        aria-label="Table of Contents"
        aria-hidden={!isOpen}
        className={`fixed top-0 left-0 bottom-0 w-80 max-w-[85vw] z-50 bg-[#FAF8F5] text-stone-800 shadow-2xl border-r border-stone-300 flex flex-col transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-[#FAF8F5]/90 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5">
            <svg
              className="w-4 h-4 text-[#8B5E3C]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
            </svg>
            <h2 className="font-serif font-bold text-sm text-stone-800">Table of Contents</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close table of contents"
            className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Outline Items List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {outline.length === 0 ? (
            <div className="text-center py-12 text-xs text-stone-500 font-serif">
              No outline available for this document.
            </div>
          ) : (
            outline.map((item, idx) => (
              <TocItemView
                key={`${item.title}-${item.pageIndex}-${idx}`}
                item={item}
                layout={layout}
                currentSpread={currentSpread}
                depth={0}
                onSelect={handleSelect}
              />
            ))
          )}
        </div>
      </aside>
    </>
  );
}

export default TocPanel;
