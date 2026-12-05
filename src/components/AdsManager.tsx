/* eslint-disable @next/next/no-img-element */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Ad, AdPosition } from '@/lib/types';

interface Props {
  onToast: (msg: string) => void;
}

export default function AdsManager({ onToast }: Props) {
  const [ads, setAds] = useState<Ad[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [position, setPosition] = useState<AdPosition>('left');
  const [uploading, setUploading] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editPosition, setEditPosition] = useState<AdPosition>('left');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const loadAds = useCallback(async () => {
    const { data, error } = await supabase
      .from('partners')
      .select('*')
      .order('position')
      .order('sort_order')
      .order('created_at');
    if (error) {
      onToast(`Ads error: ${error.message}`);
      return;
    }
    setAds((data ?? []) as Ad[]);
  }, [onToast]);

  useEffect(() => {
    loadAds();
  }, [loadAds]);


  const normalizeLink = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  const validateImage = (f: File) => {
    if (!f.type.startsWith('image/')) {
      onToast('File must be an image');
      return false;
    }
    if (f.size > 5 * 1024 * 1024) {
      onToast('Image must be under 5 MB');
      return false;
    }
    return true;
  };

  const uploadImage = async (f: File) => {
    const ext = f.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from('partners')
      .upload(path, f, { contentType: f.type, upsert: false });
    if (error) {
      onToast(`Upload failed: ${error.message}`);
      return null;
    }
    const { data } = supabase.storage.from('partners').getPublicUrl(path);
    return { path, url: data.publicUrl };
  };

  const startEdit = (ad: Ad) => {
    setEditingId(ad.id);
    setEditTitle(ad.title ?? '');
    setEditLink(ad.link_url ?? '');
    setEditPosition(ad.position);
    setEditFile(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditFile(null);
  };

  const saveEdit = async (ad: Ad) => {
    if (editFile && !validateImage(editFile)) return;
    setEditSaving(true);

    let newImage: { path: string; url: string } | null = null;
    if (editFile) {
      newImage = await uploadImage(editFile);
      if (!newImage) {
        setEditSaving(false);
        return;
      }
    }

    const patch: Partial<Ad> = {
      title: editTitle.trim() || null,
      link_url: normalizeLink(editLink) || null,
      position: editPosition,
      ...(newImage ? { image_url: newImage.url, storage_path: newImage.path } : {}),
    };

    const { error } = await supabase.from('partners').update(patch).eq('id', ad.id);
    setEditSaving(false);

    if (error) {
      if (newImage) await supabase.storage.from('partners').remove([newImage.path]);
      onToast(`Error: ${error.message}`);
      return;
    }

    if (newImage && ad.storage_path) {
      await supabase.storage.from('partners').remove([ad.storage_path]);
    }

    setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, ...patch } : a)));
    setEditingId(null);
    setEditFile(null);
    onToast('Ad updated');
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      onToast('Choose an image first');
      return;
    }
    if (!validateImage(file)) return;

    setUploading(true);
    const uploaded = await uploadImage(file);
    if (!uploaded) {
      setUploading(false);
      return;
    }
    const cleanLink = normalizeLink(linkUrl);
    const path = uploaded.path;

    const { error: insertError } = await supabase.from('partners').insert({
      title: title.trim() || null,
      image_url: uploaded.url,
      storage_path: path,
      link_url: cleanLink || null,
      position,
      active: true,
    });

    setUploading(false);
    if (insertError) {
      await supabase.storage.from('partners').remove([path]);
      onToast(`Save failed: ${insertError.message}`);
      return;
    }

    setFile(null);
    setTitle('');
    setLinkUrl('');
    setFileInputKey((k) => k + 1);
    onToast('Ad added');
    loadAds();
  };

  const toggleActive = async (ad: Ad) => {
    const { error } = await supabase
      .from('partners')
      .update({ active: !ad.active })
      .eq('id', ad.id);
    if (error) {
      onToast(`Error: ${error.message}`);
      return;
    }
    setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, active: !a.active } : a)));
    onToast(ad.active ? 'Ad hidden' : 'Ad shown');
  };

  const deleteAd = async (ad: Ad) => {
    if (!window.confirm(`Delete ${ad.title ?? 'this ad'} permanently?`)) return;
    const { data, error } = await supabase
      .from('partners')
      .delete()
      .eq('id', ad.id)
      .select('id');
    if (error) {
      onToast(`Error: ${error.message}`);
      return;
    }
    if (!data || data.length === 0) {
      onToast('Delete blocked: are you signed in as an admin?');
      return;
    }
    if (ad.storage_path) {
      await supabase.storage.from('partners').remove([ad.storage_path]);
    }
    setAds((prev) => prev.filter((a) => a.id !== ad.id));
    onToast('Ad deleted');
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <ImagePlus className="h-4 w-4 text-emerald-700" />
        Ads &amp; Sponsors
      </h2>
      <p className="mb-3 text-xs text-slate-500">
        Best size: 300 × 600 px (tall). Left and right on desktop, a scrolling strip on phones.
      </p>

      <form onSubmit={handleUpload} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Image</label>
          <input
            key={fileInputKey}
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-emerald-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Sponsor name (optional)
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. NatureFeel"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Link (optional)
          </label>
          <input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="wa.me/234... or website"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Side</label>
          <select
            value={position}
            onChange={(e) => setPosition(e.target.value as AdPosition)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={uploading}
            className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {uploading ? 'Uploading...' : 'Add Ad'}
          </button>
        </div>
      </form>

      {ads.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ads.map((ad) => (
            <div
              key={ad.id}
              className={`rounded-xl border p-2 ${
                ad.active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-50'
              }`}
            >
              {editingId === ad.id ? (
                <div className="space-y-2">
                  <img
                    src={editFile ? URL.createObjectURL(editFile) : ad.image_url}
                    alt={ad.title ?? 'Ad'}
                    className="h-28 w-full rounded-lg bg-slate-50 object-contain"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setEditFile(e.target.files?.[0] ?? null)}
                    className="w-full text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-emerald-50 file:px-2 file:py-1 file:text-[11px] file:font-semibold file:text-emerald-800"
                  />
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Sponsor name"
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                  <input
                    value={editLink}
                    onChange={(e) => setEditLink(e.target.value)}
                    placeholder="Link"
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                  <select
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value as AdPosition)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEdit(ad)}
                      disabled={editSaving}
                      className="flex-1 rounded-lg bg-emerald-900 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {editSaving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <img
                    src={ad.image_url}
                    alt={ad.title ?? 'Ad'}
                    className="h-28 w-full rounded-lg bg-slate-50 object-contain"
                  />
                  <p className="mt-1.5 truncate text-xs font-semibold text-slate-800">
                    {ad.title ?? 'Untitled'}
                  </p>
                  <p className="text-[11px] capitalize text-slate-500">
                    {ad.position} · {ad.active ? 'Showing' : 'Hidden'}
                  </p>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(ad)}
                      title="Edit"
                      className="flex-1 rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="mx-auto h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(ad)}
                      title={ad.active ? 'Hide' : 'Show'}
                      className="flex-1 rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      {ad.active ? (
                        <EyeOff className="mx-auto h-3.5 w-3.5" />
                      ) : (
                        <Eye className="mx-auto h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAd(ad)}
                      title="Delete"
                      className="flex-1 rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="mx-auto h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
