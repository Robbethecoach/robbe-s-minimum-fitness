import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { FuelProfile } from '@/lib/fuel';

export interface FuelProfileRow extends FuelProfile {
  user_id: string;
  diet: 'omnivore' | 'vegetarian' | 'vegan';
  show_numbers: boolean;
}

export interface FoodLog {
  id: string;
  eaten_on: string;
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  note: string | null;
  photo_path: string | null;
  recipe_id: string | null;
  status: 'pending' | 'estimated' | 'failed';
  kcal_low: number | null; kcal_high: number | null;
  protein_low: number | null; protein_high: number | null;
  fibre_low: number | null; fibre_high: number | null;
  estimate_note: string | null;
  created_at: string;
}

export const useFuelProfile = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['fuel_profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('fuel_profiles').select('*').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return (data as unknown as FuelProfileRow | null) ?? null;
    },
    enabled: !!user,
  });
};

/** An open food_relationship flag: numbers off, habits only, dietitian card (escalation is a hard rule). */
export const useFoodFlag = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['food_flag', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('escalation_flags')
        .select('id')
        .eq('user_id', user!.id)
        .eq('category', 'food_relationship')
        .eq('status', 'open')
        .limit(1);
      return (data?.length ?? 0) > 0;
    },
    enabled: !!user,
  });
};

export const recipeImageUrl = (path: string | null) =>
  path ? supabase.storage.from('recipe-images').getPublicUrl(path).data.publicUrl : null;

/** Shrink a photo before upload (max 1280 px JPEG): faster on mobile data, fits the AI image limits. */
export const shrinkPhoto = (file: File, max = 1280): Promise<Blob> =>
  new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
