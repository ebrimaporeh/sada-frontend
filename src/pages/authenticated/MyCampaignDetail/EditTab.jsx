import { useState, useRef } from 'react'
import { Info, CheckCircle2, AlertCircle, PauseCircle, PlayCircle, ImagePlus, X, Loader2, Trash2 } from 'lucide-react'
import {
  useCategories, useUpdateMyCampaign, useTogglePauseCampaign, useUpdateCampaignMedia,
  useDeleteGalleryImage, useCampaignPermission,
} from '@/hooks/useCampaigns'
import { DatePicker } from '@/components/custom/DatePicker'
import { SearchSelect } from '@/components/custom/SearchSelect'
import { Select } from '@/components/custom/Select'
import { Toggle } from '@/components/custom/Toggle'
import { GAMBIA_REGIONS, CAMPAIGN_STATUS, OrganizationPermission } from '@/constants'
import { compressImage } from '@/utils/imageCompression'
import { getCategoryIcon } from '@/utils/categoryIcons'

const RELATIONSHIPS = ['Self', 'Spouse', 'Child', 'Parent', 'Sibling', 'Friend', 'Community', 'Organization', 'Other']

const inputClass = 'w-full px-3 py-2.5 border rounded-xl text-sm bg-background focus:outline-hidden focus:ring-2 focus:ring-ring'
const labelClass = 'text-sm font-medium block mb-1.5'

export function CampaignPhotosCard({ campaign }) {
  const updateMedia = useUpdateCampaignMedia()
  const deleteImage = useDeleteGalleryImage()
  const coverRef = useRef()
  const galleryRef = useRef()
  const [mediaError, setMediaError] = useState('')

  async function handleCoverChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMediaError('')
    const compressed = await compressImage(file, 'campaign_cover')
    updateMedia.mutate(
      { slug: campaign.slug, cover: compressed, gallery: [] },
      { onError: (err) => setMediaError(err?.response?.data?.message || 'Failed to upload cover.') },
    )
  }

  async function handleGalleryChange(e) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setMediaError('')
    const compressed = await Promise.all(files.map((f) => compressImage(f, 'campaign_gallery')))
    updateMedia.mutate(
      { slug: campaign.slug, cover: null, gallery: compressed },
      { onError: (err) => setMediaError(err?.response?.data?.message || 'Failed to upload gallery images.') },
    )
  }

  function handleDelete(imageId) {
    setMediaError('')
    deleteImage.mutate(
      { slug: campaign.slug, imageId },
      { onError: (err) => setMediaError(err?.response?.data?.message || 'Failed to delete image.') },
    )
  }

  const images = campaign.images ?? []
  const coverImage = images.find((img) => img.is_cover)
  const galleryImages = images.filter((img) => !img.is_cover)

  return (
    <div className="border rounded-2xl bg-card p-5 space-y-4">
      <h3 className="font-semibold border-b pb-3">Campaign Photos</h3>

      {mediaError && (
        <p className="text-sm text-destructive flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4" /> {mediaError}
        </p>
      )}

      {/* Cover image */}
      <div className="space-y-2">
        <p className="text-sm font-medium">Cover Image</p>
        {coverImage ? (
          <div className="relative w-full sm:w-64 aspect-video rounded-xl overflow-hidden border bg-muted group">
            <img src={coverImage.image_url} alt="Cover" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => handleDelete(coverImage.id)}
              disabled={deleteImage.isPending}
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
            >
              {deleteImage.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            </button>
            <span className="absolute bottom-2 left-2 text-[10px] bg-black/60 text-white px-1.5 py-0.5 rounded font-medium">Cover</span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No cover image set.</p>
        )}
        <button
          type="button"
          onClick={() => coverRef.current?.click()}
          disabled={updateMedia.isPending}
          className="inline-flex items-center gap-2 text-sm border rounded-lg px-4 py-2 hover:bg-accent transition-colors disabled:opacity-50"
        >
          {updateMedia.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
          {updateMedia.isPending ? 'Uploading…' : 'Upload cover'}
        </button>
        <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
      </div>

      {/* Gallery images */}
      <div className="space-y-2">
        <p className="text-sm font-medium">Gallery Images</p>
        {galleryImages.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {galleryImages.map((img) => (
              <div key={img.id} className="relative aspect-video rounded-xl overflow-hidden border bg-muted group">
                <img src={img.image_url} alt="Gallery" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => handleDelete(img.id)}
                  disabled={deleteImage.isPending}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
                >
                  {deleteImage.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No gallery images yet.</p>
        )}
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          disabled={updateMedia.isPending}
          className="inline-flex items-center gap-2 text-sm border rounded-lg px-4 py-2 hover:bg-accent transition-colors disabled:opacity-50"
        >
          {updateMedia.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
          {updateMedia.isPending ? 'Uploading…' : 'Add to gallery'}
        </button>
        <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={handleGalleryChange} />
      </div>
    </div>
  )
}

export function EditTab({ campaign }) {
  const { categories } = useCategories()
  const updateCampaign = useUpdateMyCampaign()
  const togglePause = useTogglePauseCampaign()
  const [pauseError, setPauseError] = useState('')
  const isPaused = campaign.status === CAMPAIGN_STATUS.PAUSED
  const isSuspended = campaign.status === CAMPAIGN_STATUS.SUSPENDED
  const canPauseResume = useCampaignPermission(campaign, OrganizationPermission.PAUSE_RESUME_CAMPAIGN)
  const canTogglePause = canPauseResume &&
    (campaign.status === CAMPAIGN_STATUS.ACTIVE || campaign.status === CAMPAIGN_STATUS.PAUSED)

  function handleTogglePause() {
    setPauseError('')
    togglePause.mutate(campaign.slug, {
      onError: (err) => setPauseError(err?.response?.data?.message || 'Failed to update campaign status.'),
    })
  }

  const [form, setForm] = useState({
    title: campaign.title || '',
    short_description: campaign.short_description || '',
    story: campaign.story || '',
    goal: String(campaign.goal || ''),
    deadline: campaign.deadline || '',
    // Seeded from whether the campaign currently has one -- see the
    // toggle below (project.md's open-ended-campaign notes).
    hasDeadline: Boolean(campaign.deadline),
    category: campaign.category?.slug || campaign.category_slug || '',
    region: campaign.region || '',
    beneficiary: campaign.beneficiary || '',
    beneficiary_relationship: campaign.beneficiary_relationship || '',
    is_urgent: campaign.is_urgent || false,
    show_in_embed: campaign.show_in_embed || false,
  })
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => ({ ...f, [field]: value }))
    setSaved(false)
    setSaveError('')
  }

  function handleSave(e) {
    e.preventDefault()
    setSaveError('')
    updateCampaign.mutate(
      {
        slug: campaign.slug,
        title: form.title,
        short_description: form.short_description,
        story: form.story,
        goal: Number(form.goal),
        deadline: form.hasDeadline ? form.deadline : null,
        category: form.category,
        region: form.region,
        beneficiary: form.beneficiary,
        beneficiary_relationship: form.beneficiary_relationship,
        is_urgent: form.is_urgent,
        show_in_embed: form.show_in_embed,
      },
      {
        onSuccess: () => setSaved(true),
        onError: (err) => setSaveError(err?.response?.data?.message || 'Failed to save changes.'),
      },
    )
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
     

      <CampaignPhotosCard campaign={campaign} />

      <div className="border rounded-2xl bg-card p-5 space-y-5">
        <h3 className="font-semibold border-b pb-3">Campaign Details</h3>

        <div className="space-y-1.5">
          <label className={labelClass}>Campaign Title</label>
          <input value={form.title} onChange={set('title')} className={inputClass} maxLength={120} />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className={labelClass}>Category</label>
            <SearchSelect
              value={form.category}
              onChange={set('category')}
              placeholder="Select category"
              searchPlaceholder="Search categories…"
              options={categories.map((c) => ({ value: c.slug, label: c.name, icon: getCategoryIcon(c.icon) }))}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Region</label>
            <Select
              value={form.region}
              onChange={set('region')}
              placeholder="Select region"
              options={GAMBIA_REGIONS.map((r) => ({ value: r.value, label: r.label }))}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className={labelClass}>Beneficiary Name</label>
            <input value={form.beneficiary} onChange={set('beneficiary')} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Relationship</label>
            <Select
              value={form.beneficiary_relationship}
              onChange={set('beneficiary_relationship')}
              options={RELATIONSHIPS.map((r) => ({ value: r, label: r }))}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input type="checkbox" id="urgent" checked={form.is_urgent} onChange={set('is_urgent')} className="rounded" />
          <label htmlFor="urgent" className="text-sm font-medium cursor-pointer">Mark as Urgent</label>
        </div>

        {/* Only org-owned campaigns can ever appear in an embed -- the
            gallery only ever reads organization.campaigns (see
            fundraising_destination.resolve_embed_gallery_destinations), so
            an individually-owned campaign's show_in_embed value is never
            read at all. Hiding the toggle here avoids a setting that looks
            live but silently does nothing. */}
        {campaign.organization_id && (
          <Toggle
            checked={form.show_in_embed}
            onChange={(v) => {
              setForm((f) => ({ ...f, show_in_embed: v }))
              setSaved(false)
            }}
            label="Show in embed widget"
            description="Surfaces this campaign as a donation option in your organization's embed widget, once it's Active. Toggle off to hide it from the embed at any time."
          />
        )}
      </div>

      <div className="border rounded-2xl bg-card p-5 space-y-5">
        <h3 className="font-semibold border-b pb-3">Story &amp; Description</h3>

        <div className="space-y-1.5">
          <label className={labelClass}>Short Description</label>
          <textarea value={form.short_description} onChange={set('short_description')} rows={3} maxLength={280} className={inputClass + ' resize-none'} />
          <p className="text-xs text-muted-foreground text-right">{form.short_description.length}/280</p>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Full Story</label>
          <textarea value={form.story} onChange={set('story')} rows={10} className={inputClass + ' resize-none'} />
        </div>
      </div>

      <div className="border rounded-2xl bg-card p-5 space-y-5">
        <h3 className="font-semibold border-b pb-3">Goal &amp; Timeline</h3>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className={labelClass}>Fundraising Goal (GMD)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground text-sm">D</span>
              <input type="number" value={form.goal} onChange={set('goal')} min="100" className={inputClass + ' pl-7'} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Deadline</label>
            <DatePicker value={form.deadline} onChange={set('deadline')} className="rounded-xl" disabled={!form.hasDeadline} />
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={!form.hasDeadline}
            onChange={(e) => setForm((f) => ({ ...f, hasDeadline: !e.target.checked, deadline: e.target.checked ? '' : f.deadline }))}
            className="rounded"
          />
          <span className="text-sm">This campaign has no end date (ongoing until you complete it or it reaches its goal)</span>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 pb-4">
        <div>
          {saved && (
            <span className="text-sm text-green-600 flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4" /> Changes saved
            </span>
          )}
          {saveError && (
            <span className="text-sm text-destructive flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" /> {saveError}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={updateCampaign.isPending}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-6 py-2.5 rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm"
        >
          {updateCampaign.isPending ? (
            <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Saving…</>
          ) : 'Save Changes'}
        </button>
      </div>

      {/* Suspension is an admin decision -- there is deliberately no resume
          button here, and the server refuses it too. */}
      {isSuspended && canPauseResume && (
        <div className="border border-red-200 bg-red-50 text-red-800 rounded-2xl p-5 space-y-1.5">
          <h3 className="font-semibold">Campaign suspended</h3>
          <p className="text-sm">
            This campaign was suspended by an administrator, so it can't be resumed from here.
            {campaign.rejection_reason ? ` Reason: ${campaign.rejection_reason}` : ''} Contact support if you think this is a mistake.
          </p>
        </div>
      )}

      {canTogglePause && (
        <div className="border rounded-2xl bg-card p-5 space-y-3">
          <h3 className="font-semibold border-b pb-3">Campaign Status</h3>
          <p className="text-sm text-muted-foreground">
            {isPaused
              ? 'Your campaign is currently paused. Resume it to accept donations again.'
              : 'Pause your campaign to temporarily stop accepting donations. You can resume it at any time.'}
          </p>
          {pauseError && (
            <p className="text-sm text-destructive flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" /> {pauseError}
            </p>
          )}
          <button
            type="button"
            onClick={handleTogglePause}
            disabled={togglePause.isPending}
            className={`inline-flex items-center gap-2 font-semibold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50 text-sm border ${
              isPaused
                ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
            }`}
          >
            {togglePause.isPending ? (
              <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
            ) : isPaused ? (
              <PlayCircle className="w-4 h-4" />
            ) : (
              <PauseCircle className="w-4 h-4" />
            )}
            {togglePause.isPending ? 'Updating…' : isPaused ? 'Resume Campaign' : 'Pause Campaign'}
          </button>
        </div>
      )}
    </form>
  )
}
