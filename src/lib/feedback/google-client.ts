import { z } from 'zod';
const reviewSchema = z.object({
  reviewId: z.string().min(1).max(300), starRating: z.enum(['ONE','TWO','THREE','FOUR','FIVE']),
  comment: z.string().max(10000).optional(), createTime: z.string().datetime(), updateTime: z.string().datetime(),
  dateApproximate: z.boolean().optional(), reviewUrl: z.string().url().optional(),
  reviewer: z.object({ displayName: z.string().max(300).optional(), profilePhotoUrl: z.string().url().optional(), isAnonymous: z.boolean().optional() }),
});
export type GoogleReview = z.infer<typeof reviewSchema>;
export type GoogleLocation = {parent:string; title:string};
const pageSchema = z.object({reviews: z.array(reviewSchema).max(50).default([]), nextPageToken: z.string().max(4096).optional()});
const accountsSchema = z.object({accounts: z.array(z.object({name: z.string().regex(/^accounts\/\d+$/)})).max(20).default([])});
const locationsSchema = z.object({locations: z.array(z.object({name: z.string().regex(/^locations\/\d+$/), title: z.string().max(300).default('')})).max(100).default([])});
export const googleParent = /^accounts\/\d+\/locations\/\d+$/;
async function getJson(url: URL, token: string, request: typeof fetch) {
  const response = await request(url, {headers:{Authorization:`Bearer ${token}`}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error(response.status === 401 ? 'GOOGLE_AUTH' : response.status === 403 ? 'GOOGLE_ACCESS' : response.status === 429 ? 'GOOGLE_QUOTA' : 'GOOGLE_UNAVAILABLE');
  return response.json();
}
export async function fetchGoogleReviews(parent: string, token: string, request: typeof fetch = fetch) {
  if (!googleParent.test(parent)) throw new Error('INVALID_LOCATION');
  const reviews: GoogleReview[] = [], seen = new Set<string>();
  let pageToken = '';
  for (let page = 0; page < 100; page++) {
    const url = new URL(`https://mybusiness.googleapis.com/v4/${parent}/reviews`);
    url.searchParams.set('pageSize','50'); url.searchParams.set('orderBy','updateTime desc');
    if (pageToken) url.searchParams.set('pageToken',pageToken);
    const data = pageSchema.parse(await getJson(url, token, request));
    for (const review of data.reviews) if (review.starRating === 'FIVE' && !reviews.some(r=>r.reviewId===review.reviewId) && reviews.length < 100) reviews.push(review);
    if (!data.nextPageToken) return reviews;
    if (seen.has(data.nextPageToken)) throw new Error('GOOGLE_PAGINATION');
    seen.add(data.nextPageToken); pageToken = data.nextPageToken;
  }
  throw new Error('GOOGLE_LIMIT');
}
/** Business profiles the connected Google user manages (first page of each list: at most 20 accounts, 100 locations each). */
export async function listGoogleLocations(token: string, request: typeof fetch = fetch) {
  const {accounts} = accountsSchema.parse(await getJson(new URL('https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20'), token, request));
  const result: GoogleLocation[] = [];
  let denied = 0;
  for (const account of accounts) {
    const url = new URL(`https://mybusinessbusinessinformation.googleapis.com/v1/${account.name}/locations`);
    url.searchParams.set('readMask','name,title'); url.searchParams.set('pageSize','100');
    // An account where the user has no location role answers 403; the others still count.
    const listed = await getJson(url, token, request).catch(error => { if (accounts.length > 1 && error instanceof Error && error.message === 'GOOGLE_ACCESS') { denied++; return {}; } throw error; });
    const {locations} = locationsSchema.parse(listed);
    for (const location of locations) result.push({parent:`${account.name}/${location.name}`, title:location.title});
  }
  if (denied && denied === accounts.length) throw new Error('GOOGLE_ACCESS');
  return result;
}
