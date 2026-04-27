import React from 'react';
import { GripVertical, Star, Trash2, Image as ImageIcon } from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface SortablePhotoItemProps {
  id: string;
  url: string;
  index: number;
  isPrimary: boolean;
  onRemove: (index: number) => void;
  onSetPrimary: (index: number) => void;
  onUrlChange: (index: number, value: string) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>, index: number) => void | Promise<void>;
}

export const SortablePhotoItem: React.FC<SortablePhotoItemProps> = ({ id, url, index, isPrimary, onRemove, onSetPrimary, onUrlChange, onFileUpload }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex gap-3 items-start p-4 bg-white border ${isDragging ? 'border-neutral-900 shadow-lg' : 'border-neutral-200'} rounded-2xl transition-all group`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="p-2 text-neutral-400 hover:text-neutral-900 cursor-grab active:cursor-grabbing mt-1"
      >
        <GripVertical size={20} />
      </button>

      <div className="flex-1 space-y-3">
        <div className="flex gap-4 items-start">
          <div className="w-20 h-20 rounded-xl bg-neutral-100 overflow-hidden shrink-0 border border-neutral-200 flex items-center justify-center relative">
            {url ? (
              <img src={url} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <ImageIcon className="text-neutral-300" size={32} />
            )}
            {isPrimary && (
              <div className="absolute top-1 right-1 bg-amber-500 text-white p-1 rounded-full shadow-sm">
                <Star size={10} fill="currentColor" />
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <input
              type="text"
              value={url}
              onChange={(e) => onUrlChange(index, e.target.value)}
              className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all text-sm"
              placeholder="رابط الصورة (URL)"
            />
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-neutral-600 cursor-pointer hover:text-neutral-900 bg-neutral-100 px-3 py-1.5 rounded-lg transition-colors">
                رفع من الجهاز
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onFileUpload(e, index)}
                />
              </label>
              {!isPrimary && url && (
                <button
                  type="button"
                  onClick={() => onSetPrimary(index)}
                  className="text-xs font-bold text-amber-600 hover:text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                >
                  <Star size={12} />
                  <span>تعيين كصورة أساسية</span>
                </button>
              )}
              {isPrimary && (
                <span className="text-xs font-bold text-amber-600 flex items-center gap-1 px-3 py-1.5">
                  <Star size={12} fill="currentColor" />
                  <span>الصورة الأساسية</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onRemove(index)}
        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors mt-1"
      >
        <Trash2 size={20} />
      </button>
    </div>
  );
}
