export const VIDEO_SELECT = `id, title, description, videoUrl, thumbnailUrl, duration, contentType,
  likeCount, commentCount, shareCount, saveCount, viewCount, createdAt,
  category:Category(slug, name),
  creator:User!Video_creatorId_fkey(id, username, name, image, isVerified,
    followerCount, creatorProfile:CreatorProfile(displayName, tagline, socialLinks)),
  products:ProductLink(id, title, url, price, imageUrl, isAffiliate)`;

export const USER_CREATOR_SELECT = `id, username, name, image, isVerified, followerCount, videoCount,
  creatorProfile:CreatorProfile(displayName, tagline, categoryId)`;

export const USER_BRAND_SELECT = `id, username, name, image, isVerified, followerCount, videoCount,
  brandProfile:BrandProfile(brandName, description, logo, website, categoryId)`;
