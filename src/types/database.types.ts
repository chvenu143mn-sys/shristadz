export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "_rls_policy_backup": {
                  Row: {
                    "cmd": string,"created_at": string | null,"id": number,"policyname": string,"qual": string | null,"roles": string,"tablename": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cmd": string,"created_at"?: string | null,"id"?: number,"policyname": string,"qual"?: string | null,"roles": string,"tablename": string
                  }
                  Update: {
                    "cmd"?: string,"created_at"?: string | null,"id"?: number,"policyname"?: string,"qual"?: string | null,"roles"?: string,"tablename"?: string
                  }
                  Relationships: [
                    
                  ]
                },"Account": {
                  Row: {
                    "access_token": string | null,"expires_at": number | null,"id": string,"id_token": string | null,"provider": string,"providerAccountId": string,"refresh_token": string | null,"scope": string | null,"session_state": string | null,"token_type": string | null,"type": string,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string | null,"expires_at"?: number | null,"id": string,"id_token"?: string | null,"provider": string,"providerAccountId": string,"refresh_token"?: string | null,"scope"?: string | null,"session_state"?: string | null,"token_type"?: string | null,"type": string,"userId": string
                  }
                  Update: {
                    "access_token"?: string | null,"expires_at"?: number | null,"id"?: string,"id_token"?: string | null,"provider"?: string,"providerAccountId"?: string,"refresh_token"?: string | null,"scope"?: string | null,"session_state"?: string | null,"token_type"?: string | null,"type"?: string,"userId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Account_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_audit_log": {
                  Row: {
                    "action": string,"admin_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"id": string,"ip": string | null,"request_id": string | null,"resource_id": string | null,"resource_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: string,"ip"?: string | null,"request_id"?: string | null,"resource_id"?: string | null,"resource_type"?: string | null
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: string,"ip"?: string | null,"request_id"?: string | null,"resource_id"?: string | null,"resource_type"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"admin_rate_limit_policies": {
                  Row: {
                    "route_key": string,"method": string,"enabled": boolean,"limit_count": number,"window_seconds": number,"scope": string,"category": string,"notes": string | null,"updated_by": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "route_key": string,"method": string,"enabled"?: boolean,"limit_count": number,"window_seconds": number,"scope": string,"category": string,"notes"?: string | null,"updated_by"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "route_key"?: string,"method"?: string,"enabled"?: boolean,"limit_count"?: number,"window_seconds"?: number,"scope"?: string,"category"?: string,"notes"?: string | null,"updated_by"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"main_rate_limit_policies": {
                  Row: {
                    "route_key": string,"method": string,"enabled": boolean,"limit_count": number,"window_seconds": number,"scope": string,"category": string,"notes": string | null,"updated_by": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "route_key": string,"method": string,"enabled"?: boolean,"limit_count": number,"window_seconds": number,"scope": string,"category": string,"notes"?: string | null,"updated_by"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "route_key"?: string,"method"?: string,"enabled"?: boolean,"limit_count"?: number,"window_seconds"?: number,"scope"?: string,"category"?: string,"notes"?: string | null,"updated_by"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admin_elevation_token": {
                  Row: {
                    "created_at": string,"createdIp": string | null,"createdUserAgent": string | null,"expiresAt": string | null,"token_hash": string,"usedAt": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"createdIp"?: string | null,"createdUserAgent"?: string | null,"expiresAt"?: string | null,"token_hash": string,"usedAt"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"createdIp"?: string | null,"createdUserAgent"?: string | null,"expiresAt"?: string | null,"token_hash"?: string,"usedAt"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"AdminPromotionRequest": {
                  Row: {
                    "createdAt": string,"decidedAt": string | null,"decidedBy": string | null,"decisionNote": string | null,"id": string,"reason": string,"requestedBy": string,"status": string,"targetUserId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"decidedAt"?: string | null,"decidedBy"?: string | null,"decisionNote"?: string | null,"id"?: string,"reason": string,"requestedBy": string,"status"?: string,"targetUserId": string
                  }
                  Update: {
                    "createdAt"?: string,"decidedAt"?: string | null,"decidedBy"?: string | null,"decisionNote"?: string | null,"id"?: string,"reason"?: string,"requestedBy"?: string,"status"?: string,"targetUserId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "adminpromotionrequest_decidedby_fkey"
      columns: ["decidedBy"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adminpromotionrequest_requestedby_fkey"
      columns: ["requestedBy"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adminpromotionrequest_targetuserid_fkey"
      columns: ["targetUserId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"app_setting": {
                  Row: {
                    "key": string,"updated_at": string,"value": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value"?: string | null
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"AppSetting": {
                  Row: {
                    "id": string,"key": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"key": string,"value": string
                  }
                  Update: {
                    "id"?: string,"key"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"AuditLog": {
                  Row: {
                    "action": string,"createdAt": string,"entity": string | null,"entityId": string | null,"id": string,"metadata": Json | null,"userId": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"createdAt"?: string,"entity"?: string | null,"entityId"?: string | null,"id"?: string,"metadata"?: Json | null,"userId"?: string | null
                  }
                  Update: {
                    "action"?: string,"createdAt"?: string,"entity"?: string | null,"entityId"?: string | null,"id"?: string,"metadata"?: Json | null,"userId"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "AuditLog_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"Block": {
                  Row: {
                    "blockedId": string,"blockerId": string,"createdAt": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blockedId": string,"blockerId": string,"createdAt"?: string,"id"?: string
                  }
                  Update: {
                    "blockedId"?: string,"blockerId"?: string,"createdAt"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"brand_pilot_products": {
                  Row: {
                    "createdAt": string,"id": string,"notes": string | null,"pilot_id": string,"product_name": string,"product_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"id": string,"notes"?: string | null,"pilot_id": string,"product_name": string,"product_url"?: string | null
                  }
                  Update: {
                    "createdAt"?: string,"id"?: string,"notes"?: string | null,"pilot_id"?: string,"product_name"?: string,"product_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_pilot_products_pilot_id_fkey"
      columns: ["pilot_id"]
isOneToOne: false
      referencedRelation: "brand_pilots"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_pilots": {
                  Row: {
                    "brand_name": string,"brand_user_id": string,"createdAt": string,"id": string,"notes": string | null,"status": string,"updatedAt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_name": string,"brand_user_id": string,"createdAt"?: string,"id": string,"notes"?: string | null,"status"?: string,"updatedAt"?: string
                  }
                  Update: {
                    "brand_name"?: string,"brand_user_id"?: string,"createdAt"?: string,"id"?: string,"notes"?: string | null,"status"?: string,"updatedAt"?: string
                  }
                  Relationships: [
                    
                  ]
                },"BrandApplication": {
                  Row: {
                    "brandName": string,"category": string | null,"contactEmail": string,"createdAt": string,"id": string,"pitch": string | null,"rejectionReason": string | null,"reviewedAt": string | null,"reviewedById": string | null,"status": string,"updatedAt": string,"userId": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brandName": string,"category"?: string | null,"contactEmail": string,"createdAt"?: string,"id"?: string,"pitch"?: string | null,"rejectionReason"?: string | null,"reviewedAt"?: string | null,"reviewedById"?: string | null,"status"?: string,"updatedAt"?: string,"userId": string,"website"?: string | null
                  }
                  Update: {
                    "brandName"?: string,"category"?: string | null,"contactEmail"?: string,"createdAt"?: string,"id"?: string,"pitch"?: string | null,"rejectionReason"?: string | null,"reviewedAt"?: string | null,"reviewedById"?: string | null,"status"?: string,"updatedAt"?: string,"userId"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "BrandApplication_reviewedById_fkey"
      columns: ["reviewedById"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "BrandApplication_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"BrandProfile": {
                  Row: {
                    "brandName": string,"categoryId": string,"createdAt": string,"description": string | null,"id": string,"isBrandVerified": boolean | null,"logo": string | null,"updatedAt": string,"userId": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brandName": string,"categoryId": string,"createdAt"?: string,"description"?: string | null,"id": string,"isBrandVerified"?: boolean | null,"logo"?: string | null,"updatedAt": string,"userId": string,"website"?: string | null
                  }
                  Update: {
                    "brandName"?: string,"categoryId"?: string,"createdAt"?: string,"description"?: string | null,"id"?: string,"isBrandVerified"?: boolean | null,"logo"?: string | null,"updatedAt"?: string,"userId"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "BrandProfile_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "BrandProfile_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"Category": {
                  Row: {
                    "createdAt": string,"icon": string | null,"id": string,"imageUrl": string | null,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"icon"?: string | null,"id": string,"imageUrl"?: string | null,"name": string,"slug": string
                  }
                  Update: {
                    "createdAt"?: string,"icon"?: string | null,"id"?: string,"imageUrl"?: string | null,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"CmsPage": {
                  Row: {
                    "content": string,"createdAt": string,"id": string,"isPublished": boolean,"slug": string,"title": string,"updatedAt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"createdAt"?: string,"id": string,"isPublished"?: boolean,"slug": string,"title": string,"updatedAt": string
                  }
                  Update: {
                    "content"?: string,"createdAt"?: string,"id"?: string,"isPublished"?: boolean,"slug"?: string,"title"?: string,"updatedAt"?: string
                  }
                  Relationships: [
                    
                  ]
                },"Comment": {
                  Row: {
                    "createdAt": string,"deletedAt": string | null,"deletedByUserId": string | null,"id": string,"text": string,"userId": string,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"deletedAt"?: string | null,"deletedByUserId"?: string | null,"id": string,"text": string,"userId": string,"videoId": string
                  }
                  Update: {
                    "createdAt"?: string,"deletedAt"?: string | null,"deletedByUserId"?: string | null,"id"?: string,"text"?: string,"userId"?: string,"videoId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Comment_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Comment_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Comment_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"commercial_disclosures": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"creator_id": string,"disclosure_type": string,"id": string,"policy_version_id": string | null,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"creator_id": string,"disclosure_type": string,"id"?: string,"policy_version_id"?: string | null,"video_id": string
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"creator_id"?: string,"disclosure_type"?: string,"id"?: string,"policy_version_id"?: string | null,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "commercial_disclosures_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commercial_disclosures_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commercial_disclosures_policy_version_id_fkey"
      columns: ["policy_version_id"]
isOneToOne: false
      referencedRelation: "legal_document_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commercial_disclosures_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "commercial_disclosures_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"CreatorApplication": {
                  Row: {
                    "audienceSize": string | null,"bio": string | null,"categoryId": string | null,"contentFormats": string[] | null,"contentLanguages": string[] | null,"contentSampleType": string | null,"contentSampleUrl": string | null,"createdAt": string,"displayName": string,"equipment": string | null,"id": string,"instagramHandle": string | null,"motivation": string | null,"productExperience": string | null,"publishFrequency": string | null,"rejectionReason": string | null,"reviewedAt": string | null,"reviewedById": string | null,"status": string,"tagline": string | null,"updatedAt": string,"userId": string,"websiteUrl": string | null,"youtubeHandle": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audienceSize"?: string | null,"bio"?: string | null,"categoryId"?: string | null,"contentFormats"?: string[] | null,"contentLanguages"?: string[] | null,"contentSampleType"?: string | null,"contentSampleUrl"?: string | null,"createdAt"?: string,"displayName": string,"equipment"?: string | null,"id"?: string,"instagramHandle"?: string | null,"motivation"?: string | null,"productExperience"?: string | null,"publishFrequency"?: string | null,"rejectionReason"?: string | null,"reviewedAt"?: string | null,"reviewedById"?: string | null,"status"?: string,"tagline"?: string | null,"updatedAt"?: string,"userId": string,"websiteUrl"?: string | null,"youtubeHandle"?: string | null
                  }
                  Update: {
                    "audienceSize"?: string | null,"bio"?: string | null,"categoryId"?: string | null,"contentFormats"?: string[] | null,"contentLanguages"?: string[] | null,"contentSampleType"?: string | null,"contentSampleUrl"?: string | null,"createdAt"?: string,"displayName"?: string,"equipment"?: string | null,"id"?: string,"instagramHandle"?: string | null,"motivation"?: string | null,"productExperience"?: string | null,"publishFrequency"?: string | null,"rejectionReason"?: string | null,"reviewedAt"?: string | null,"reviewedById"?: string | null,"status"?: string,"tagline"?: string | null,"updatedAt"?: string,"userId"?: string,"websiteUrl"?: string | null,"youtubeHandle"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "CreatorApplication_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "CreatorApplication_reviewedById_fkey"
      columns: ["reviewedById"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "CreatorApplication_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"CreatorModerationVerdict": {
                  Row: {
                    "actionKey": string,"actorId": string,"createdAt": string,"creatorId": string,"id": string,"outcome": string,"reason": string | null,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actionKey": string,"actorId": string,"createdAt"?: string,"creatorId": string,"id"?: string,"outcome": string,"reason"?: string | null,"videoId": string
                  }
                  Update: {
                    "actionKey"?: string,"actorId"?: string,"createdAt"?: string,"creatorId"?: string,"id"?: string,"outcome"?: string,"reason"?: string | null,"videoId"?: string
                  }
                  Relationships: [
                    
                  ]
                },"CreatorProfile": {
                  Row: {
                    "categoryId": string,"createdAt": string,"displayName": string,"id": string,"socialLinks": Json | null,"tagline": string | null,"updatedAt": string,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categoryId": string,"createdAt"?: string,"displayName": string,"id": string,"socialLinks"?: Json | null,"tagline"?: string | null,"updatedAt": string,"userId": string
                  }
                  Update: {
                    "categoryId"?: string,"createdAt"?: string,"displayName"?: string,"id"?: string,"socialLinks"?: Json | null,"tagline"?: string | null,"updatedAt"?: string,"userId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "CreatorProfile_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "CreatorProfile_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"CreatorStrike": {
                  Row: {
                    "actionKey": string,"createdAt": string,"creatorId": string,"id": string,"reason": string,"videoId": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actionKey": string,"createdAt"?: string,"creatorId": string,"id"?: string,"reason": string,"videoId"?: string | null
                  }
                  Update: {
                    "actionKey"?: string,"createdAt"?: string,"creatorId"?: string,"id"?: string,"reason"?: string,"videoId"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"CreatorUploadHold": {
                  Row: {
                    "createdBy": string | null,"creatorId": string,"endsAt": string,"id": string,"reason": string,"source": string,"startsAt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdBy"?: string | null,"creatorId": string,"endsAt": string,"id"?: string,"reason": string,"source": string,"startsAt"?: string
                  }
                  Update: {
                    "createdBy"?: string | null,"creatorId"?: string,"endsAt"?: string,"id"?: string,"reason"?: string,"source"?: string,"startsAt"?: string
                  }
                  Relationships: [
                    
                  ]
                },"csp_reports": {
                  Row: {
                    "blocked_uri": string | null,"column_number": number | null,"created_at": string,"disposition": string | null,"document_uri": string | null,"effective_directive": string | null,"id": number,"ip": unknown,"line_number": number | null,"raw": Json | null,"script_sample": string | null,"source_file": string | null,"user_agent": string | null,"violated_directive": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_uri"?: string | null,"column_number"?: number | null,"created_at"?: string,"disposition"?: string | null,"document_uri"?: string | null,"effective_directive"?: string | null,"id"?: number,"ip"?: unknown,"line_number"?: number | null,"raw"?: Json | null,"script_sample"?: string | null,"source_file"?: string | null,"user_agent"?: string | null,"violated_directive"?: string | null
                  }
                  Update: {
                    "blocked_uri"?: string | null,"column_number"?: number | null,"created_at"?: string,"disposition"?: string | null,"document_uri"?: string | null,"effective_directive"?: string | null,"id"?: number,"ip"?: unknown,"line_number"?: number | null,"raw"?: Json | null,"script_sample"?: string | null,"source_file"?: string | null,"user_agent"?: string | null,"violated_directive"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"Deal": {
                  Row: {
                    "brandId": string,"categoryId": string | null,"couponCode": string | null,"createdAt": string,"createdBy": string,"description": string | null,"discountPercent": number | null,"endsAt": string | null,"id": string,"imageUrl": string | null,"mrp": number | null,"salePrice": number | null,"startsAt": string | null,"status": string,"tapCount": number,"title": string,"updatedAt": string,"url": string,"videoId": string | null,"viewCount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brandId": string,"categoryId"?: string | null,"couponCode"?: string | null,"createdAt"?: string,"createdBy": string,"description"?: string | null,"discountPercent"?: never,"endsAt"?: string | null,"id"?: string,"imageUrl"?: string | null,"mrp"?: number | null,"salePrice"?: number | null,"startsAt"?: string | null,"status"?: string,"tapCount"?: number,"title": string,"updatedAt"?: string,"url": string,"videoId"?: string | null,"viewCount"?: number
                  }
                  Update: {
                    "brandId"?: string,"categoryId"?: string | null,"couponCode"?: string | null,"createdAt"?: string,"createdBy"?: string,"description"?: string | null,"discountPercent"?: never,"endsAt"?: string | null,"id"?: string,"imageUrl"?: string | null,"mrp"?: number | null,"salePrice"?: number | null,"startsAt"?: string | null,"status"?: string,"tapCount"?: number,"title"?: string,"updatedAt"?: string,"url"?: string,"videoId"?: string | null,"viewCount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "Deal_brandId_fkey"
      columns: ["brandId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Deal_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Deal_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Deal_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"DealCategory": {
                  Row: {
                    "createdAt": string,"description": string | null,"id": string,"isActive": boolean,"name": string,"slotCount": number,"slug": string,"updatedAt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"description"?: string | null,"id"?: string,"isActive"?: boolean,"name": string,"slotCount"?: number,"slug": string,"updatedAt"?: string
                  }
                  Update: {
                    "createdAt"?: string,"description"?: string | null,"id"?: string,"isActive"?: boolean,"name"?: string,"slotCount"?: number,"slug"?: string,"updatedAt"?: string
                  }
                  Relationships: [
                    
                  ]
                },"DealSlot": {
                  Row: {
                    "brandId": string,"categoryId": string,"createdAt": string,"expiresAt": string | null,"reservedAt": string | null,"status": string,"usedAt": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brandId": string,"categoryId": string,"createdAt"?: string,"expiresAt"?: string | null,"id"?: string,"reservedAt"?: string | null,"status"?: string,"usedAt"?: string | null
                  }
                  Update: {
                    "brandId"?: string,"categoryId"?: string,"createdAt"?: string,"expiresAt"?: string | null,"id"?: string,"reservedAt"?: string | null,"status"?: string,"usedAt"?: string | null
                  }
                  Relationships: [
                    {
       foreignKeyName: "DealSlot_brandId_fkey"
       columns: ["brandId"]
 isOneToOne: false
       referencedRelation: "User"
       referencedColumns: ["id"]
     },{
       foreignKeyName: "DealSlot_categoryId_fkey"
       columns: ["categoryId"]
 isOneToOne: false
       referencedRelation: "DealCategory"
       referencedColumns: ["id"]
     }
                  ]
                },"EliteGrant": {
                  Row: {
                    "createdAt": string,"decidedAt": string | null,"decisionBy": string | null,"durationDays": number | null,"feedback": string | null,"grantedAt": string | null,"grantedById": string | null,"id": string,"note": string | null,"priorPlan": string | null,"priorStatus": string | null,"state": string,"userId": string,"validUntil": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"decidedAt"?: string | null,"decisionBy"?: string | null,"durationDays"?: number | null,"feedback"?: string | null,"grantedAt"?: string | null,"grantedById"?: string | null,"id"?: string,"note"?: string | null,"priorPlan"?: string | null,"priorStatus"?: string | null,"state"?: string,"userId": string,"validUntil"?: string | null
                  }
                  Update: {
                    "createdAt"?: string,"decidedAt"?: string | null,"decisionBy"?: string | null,"durationDays"?: number | null,"feedback"?: string | null,"grantedAt"?: string | null,"grantedById"?: string | null,"id"?: string,"note"?: string | null,"priorPlan"?: string | null,"priorStatus"?: string | null,"state"?: string,"userId"?: string,"validUntil"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "EliteGrant_grantedById_fkey"
      columns: ["grantedById"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "EliteGrant_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"Follow": {
                  Row: {
                    "createdAt": string,"followerId": string,"followingId": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"followerId": string,"followingId": string,"id": string
                  }
                  Update: {
                    "createdAt"?: string,"followerId"?: string,"followingId"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Follow_followerId_fkey"
      columns: ["followerId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Follow_followingId_fkey"
      columns: ["followingId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"Hashtag": {
                  Row: {
                    "createdAt": string,"id": string,"tag": string,"videoCount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"id"?: string,"tag": string,"videoCount"?: number
                  }
                  Update: {
                    "createdAt"?: string,"id"?: string,"tag"?: string,"videoCount"?: number
                  }
                  Relationships: [
                    
                  ]
                },"device_registrations": {
                  Row: {
                    "app_version": string | null,"created_at": string,"device_name": string | null,"id": string,"installation_id": string | null,"last_provider_error": string | null,"last_provider_ok_at": string | null,"last_seen_at": string | null,"last_token_refresh_at": string | null,"locale": string | null,"os_version": string | null,"permission_state": string,"platform": string,"provider": string,"revoked_at": string | null,"status": string,"time_zone": string | null,"token": string,"token_hash": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"device_name"?: string | null,"id"?: string,"installation_id"?: string | null,"last_provider_error"?: string | null,"last_provider_ok_at"?: string | null,"last_seen_at"?: string | null,"last_token_refresh_at"?: string | null,"locale"?: string | null,"os_version"?: string | null,"permission_state"?: string,"platform": string,"provider"?: string,"revoked_at"?: string | null,"status"?: string,"time_zone"?: string | null,"token": string,"token_hash": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"device_name"?: string | null,"id"?: string,"installation_id"?: string | null,"last_provider_error"?: string | null,"last_provider_ok_at"?: string | null,"last_seen_at"?: string | null,"last_token_refresh_at"?: string | null,"locale"?: string | null,"os_version"?: string | null,"permission_state"?: string,"platform"?: string,"provider"?: string,"revoked_at"?: string | null,"status"?: string,"time_zone"?: string | null,"token"?: string,"token_hash"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "device_registrations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"interaction_events": {
                  Row: {
                    "created_at": string,"event_type": string,"id": number,"meta": NonNullable<Json>,"product_link_id": string | null,"ref_code": string | null,"target_id": string | null,"video_id": string | null,"viewer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: never,"meta"?: NonNullable<Json>,"product_link_id"?: string | null,"ref_code"?: string | null,"target_id"?: string | null,"video_id"?: string | null,"viewer_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: never,"meta"?: NonNullable<Json>,"product_link_id"?: string | null,"ref_code"?: string | null,"target_id"?: string | null,"video_id"?: string | null,"viewer_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"landing_tests": {
                  Row: {
                    "answer": string | null,"created_at": string,"id": number,"is_correct": boolean | null,"meta": NonNullable<Json>,"test_type": string,"variant": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"created_at"?: string,"id"?: never,"is_correct"?: boolean | null,"meta"?: NonNullable<Json>,"test_type": string,"variant"?: string | null
                  }
                  Update: {
                    "answer"?: string | null,"created_at"?: string,"id"?: never,"is_correct"?: boolean | null,"meta"?: NonNullable<Json>,"test_type"?: string,"variant"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"legal_document_versions": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"change_severity": string,"change_summary": string | null,"content": string,"content_hash": string | null,"created_at": string,"created_by": string | null,"document_id": string,"effective_at": string | null,"id": string,"major_version": number,"minor_version": number,"published_at": string | null,"published_by": string | null,"requires_notification": boolean,"requires_reacceptance": boolean,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"superseded_at": string | null,"updated_at": string,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"change_severity"?: string,"change_summary"?: string | null,"content"?: string,"content_hash"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_id": string,"effective_at"?: string | null,"id"?: string,"major_version"?: number,"minor_version"?: number,"published_at"?: string | null,"published_by"?: string | null,"requires_notification"?: boolean,"requires_reacceptance"?: boolean,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"superseded_at"?: string | null,"updated_at"?: string,"version"?: never
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"change_severity"?: string,"change_summary"?: string | null,"content"?: string,"content_hash"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_id"?: string,"effective_at"?: string | null,"id"?: string,"major_version"?: number,"minor_version"?: number,"published_at"?: string | null,"published_by"?: string | null,"requires_notification"?: boolean,"requires_reacceptance"?: boolean,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"superseded_at"?: string | null,"updated_at"?: string,"version"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_document_versions_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_document_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_document_versions_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "legal_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_document_versions_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_document_versions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"legal_documents": {
                  Row: {
                    "audience": string,"category": string,"created_at": string,"created_by": string | null,"default_reacceptance_behavior": string,"description": string | null,"document_type": string,"id": string,"is_active": boolean,"is_required": boolean,"requires_acceptance": boolean,"slug": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"default_reacceptance_behavior"?: string,"description"?: string | null,"document_type": string,"id"?: string,"is_active"?: boolean,"is_required"?: boolean,"requires_acceptance"?: boolean,"slug": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "audience"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"default_reacceptance_behavior"?: string,"description"?: string | null,"document_type"?: string,"id"?: string,"is_active"?: boolean,"is_required"?: boolean,"requires_acceptance"?: boolean,"slug"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_documents_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"legal_reacceptance_requirements": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"id": string,"required_version_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"required_version_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"required_version_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_reacceptance_requirements_required_version_id_fkey"
      columns: ["required_version_id"]
isOneToOne: false
      referencedRelation: "legal_document_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_reacceptance_requirements_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"legal_update_notifications": {
                  Row: {
                    "channel": string,"created_at": string,"document_version_id": string,"id": string,"opened_at": string | null,"sent_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"created_at"?: string,"document_version_id": string,"id"?: string,"opened_at"?: string | null,"sent_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"document_version_id"?: string,"id"?: string,"opened_at"?: string | null,"sent_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legal_update_notifications_document_version_id_fkey"
      columns: ["document_version_id"]
isOneToOne: false
      referencedRelation: "legal_document_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "legal_update_notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"Like": {
                  Row: {
                    "createdAt": string,"id": string,"userId": string,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"id": string,"userId": string,"videoId": string
                  }
                  Update: {
                    "createdAt"?: string,"id"?: string,"userId"?: string,"videoId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Like_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Like_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Like_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"media_cleanup_queue": {
                  Row: {
                    "attempts": number,"completed_at": string | null,"created_at": string,"id": number,"kind": string,"last_error": string | null,"max_attempts": number,"next_attempt_at": string,"ref": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: number,"kind": string,"last_error"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string,"ref": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: number,"kind"?: string,"last_error"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string,"ref"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"metrics_snapshot": {
                  Row: {
                    "cache_hit_ratio": number | null,"captured_at": string,"db_active_conns": number | null,"id": number,"queue_backlog": number | null,"reads_per_sec": number | null,"user_count": number | null,"video_count": number | null,"writes_per_sec": number | null,"xact_per_sec": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cache_hit_ratio"?: number | null,"captured_at"?: string,"db_active_conns"?: number | null,"id"?: never,"queue_backlog"?: number | null,"reads_per_sec"?: number | null,"user_count"?: number | null,"video_count"?: number | null,"writes_per_sec"?: number | null,"xact_per_sec"?: number | null
                  }
                  Update: {
                    "cache_hit_ratio"?: number | null,"captured_at"?: string,"db_active_conns"?: number | null,"id"?: never,"queue_backlog"?: number | null,"reads_per_sec"?: number | null,"user_count"?: number | null,"video_count"?: number | null,"writes_per_sec"?: number | null,"xact_per_sec"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"metrics_state": {
                  Row: {
                    "key": string,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"Notification": {
                  Row: {
                    "body": string | null,"createdAt": string,"data": Json | null,"id": string,"isRead": boolean,"title": string,"type": string,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"createdAt"?: string,"data"?: Json | null,"id": string,"isRead"?: boolean,"title": string,"type": string,"userId": string
                  }
                  Update: {
                    "body"?: string | null,"createdAt"?: string,"data"?: Json | null,"id"?: string,"isRead"?: boolean,"title"?: string,"type"?: string,"userId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Notification_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_archive": {
                  Row: {
                    "body": string | null,"createdAt": string,"data": Json | null,"id": string,"isRead": boolean,"title": string,"type": string,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"createdAt"?: string,"data"?: Json | null,"id": string,"isRead"?: boolean,"title": string,"type": string,"userId": string
                  }
                  Update: {
                    "body"?: string | null,"createdAt"?: string,"data"?: Json | null,"id"?: string,"isRead"?: boolean,"title"?: string,"type"?: string,"userId"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_campaigns": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"audience": string,"batch_size": number,"body": string,"cancelled_at": string | null,"completed_at": string | null,"created_at": string,"created_by": string,"destination": string | null,"expires_at": string | null,"id": string,"last_error": string | null,"schedule_at": string | null,"segment": Json,"started_at": string | null,"status": string,"throttle_ms": number,"timezone": string,"title": string,"updated_at": string,"user_ids": string[]
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"audience"?: string,"batch_size"?: number,"body": string,"cancelled_at"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by": string,"destination"?: string | null,"expires_at"?: string | null,"id"?: string,"last_error"?: string | null,"schedule_at"?: string | null,"segment"?: Json,"started_at"?: string | null,"status"?: string,"throttle_ms"?: number,"timezone"?: string,"title": string,"updated_at"?: string,"user_ids"?: string[]
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"audience"?: string,"batch_size"?: number,"body"?: string,"cancelled_at"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string,"destination"?: string | null,"expires_at"?: string | null,"id"?: string,"last_error"?: string | null,"schedule_at"?: string | null,"segment"?: Json,"started_at"?: string | null,"status"?: string,"throttle_ms"?: number,"timezone"?: string,"title"?: string,"updated_at"?: string,"user_ids"?: string[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_campaigns_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_campaigns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_deliveries": {
                  Row: {
                    "accepted_at": string | null,"attempts": number,"claim_token": string | null,"claimed_at": string | null,"clicked_at": string | null,"created_at": string,"final_failure_reason": string | null,"id": string,"idempotency_key": string,"kind": string,"last_error": string | null,"lease_expires_at": string | null,"next_attempt_at": string,"notification_id": string,"opened_at": string | null,"provider": string,"provider_message_id": string | null,"provider_status": number | null,"registration_id": string | null,"state": string,"subscription_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"attempts"?: number,"claim_token"?: string | null,"claimed_at"?: string | null,"clicked_at"?: string | null,"created_at"?: string,"final_failure_reason"?: string | null,"id"?: string,"idempotency_key": string,"kind": string,"last_error"?: string | null,"lease_expires_at"?: string | null,"next_attempt_at"?: string,"notification_id": string,"opened_at"?: string | null,"provider": string,"provider_message_id"?: string | null,"provider_status"?: number | null,"registration_id"?: string | null,"state"?: string,"subscription_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"attempts"?: number,"claim_token"?: string | null,"claimed_at"?: string | null,"clicked_at"?: string | null,"created_at"?: string,"final_failure_reason"?: string | null,"id"?: string,"idempotency_key"?: string,"kind"?: string,"last_error"?: string | null,"lease_expires_at"?: string | null,"next_attempt_at"?: string,"notification_id"?: string,"opened_at"?: string | null,"provider"?: string,"provider_message_id"?: string | null,"provider_status"?: number | null,"registration_id"?: string | null,"state"?: string,"subscription_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_deliveries_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "device_registrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_deliveries_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "push_subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_events": {
                  Row: {
                    "channel": string,"created_at": string,"event_type": string,"id": string,"notification_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"created_at"?: string,"event_type": string,"id"?: string,"notification_id": string,"user_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"event_type"?: string,"id"?: string,"notification_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_quiet_hours": {
                  Row: {
                    "days": number[],"enabled": boolean,"end_minute": number,"exempt_types": string[],"start_minute": number,"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "days"?: number[],"enabled"?: boolean,"end_minute"?: number,"exempt_types"?: string[],"start_minute"?: number,"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "days"?: number[],"enabled"?: boolean,"end_minute"?: number,"exempt_types"?: string[],"start_minute"?: number,"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_quiet_hours_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_orphan_backup_20260926": {
                  Row: {
                    "body": string | null,"createdAt": string | null,"data": Json | null,"id": string | null,"isRead": boolean | null,"title": string | null,"type": string | null,"userId": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"createdAt"?: string | null,"data"?: Json | null,"id"?: string | null,"isRead"?: boolean | null,"title"?: string | null,"type"?: string | null,"userId"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"createdAt"?: string | null,"data"?: Json | null,"id"?: string | null,"isRead"?: boolean | null,"title"?: string | null,"type"?: string | null,"userId"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"PlanEvent": {
                  Row: {
                    "actor": string | null,"createdAt": string,"event": string,"fromPlan": string | null,"fromStatus": string | null,"id": string,"meta": NonNullable<Json>,"providerRef": string | null,"reason": string | null,"toPlan": string | null,"toStatus": string | null,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"createdAt"?: string,"event": string,"fromPlan"?: string | null,"fromStatus"?: string | null,"id"?: string,"meta"?: NonNullable<Json>,"providerRef"?: string | null,"reason"?: string | null,"toPlan"?: string | null,"toStatus"?: string | null,"userId": string
                  }
                  Update: {
                    "actor"?: string | null,"createdAt"?: string,"event"?: string,"fromPlan"?: string | null,"fromStatus"?: string | null,"id"?: string,"meta"?: NonNullable<Json>,"providerRef"?: string | null,"reason"?: string | null,"toPlan"?: string | null,"toStatus"?: string | null,"userId"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_events": {
                  Row: {
                    "created_at": string,"id": string,"level": string | null,"message": string | null,"meta": Json | null,"route": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"level"?: string | null,"message"?: string | null,"meta"?: Json | null,"route"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"level"?: string | null,"message"?: string | null,"meta"?: Json | null,"route"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"Product": {
                  Row: {
                    "canonicalUrl": string,"categoryId": string | null,"clickCount": number,"createdAt": string,"id": string,"imageUrl": string | null,"priceMax": number | null,"priceMin": number | null,"storeName": string | null,"title": string,"updatedAt": string,"urlHash": string,"videoCount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "canonicalUrl": string,"categoryId"?: string | null,"clickCount"?: number,"createdAt"?: string,"id": string,"imageUrl"?: string | null,"priceMax"?: number | null,"priceMin"?: number | null,"storeName"?: string | null,"title": string,"updatedAt"?: string,"urlHash": string,"videoCount"?: number
                  }
                  Update: {
                    "canonicalUrl"?: string,"categoryId"?: string | null,"clickCount"?: number,"createdAt"?: string,"id"?: string,"imageUrl"?: string | null,"priceMax"?: number | null,"priceMin"?: number | null,"storeName"?: string | null,"title"?: string,"updatedAt"?: string,"urlHash"?: string,"videoCount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "Product_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    }
                  ]
                },"product_questions": {
                  Row: {
                    "answer": string | null,"createdAt": string,"id": string,"productId": string,"question": string,"userId": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"createdAt"?: string,"id"?: string,"productId": string,"question": string,"userId": string,"username"?: string | null
                  }
                  Update: {
                    "answer"?: string | null,"createdAt"?: string,"id"?: string,"productId"?: string,"question"?: string,"userId"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_questions_productId_fkey"
      columns: ["productId"]
isOneToOne: false
      referencedRelation: "ProductLink"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_questions_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"ProductLink": {
                  Row: {
                    "clickCount": number,"couponCode": string | null,"couponLabel": string | null,"createdAt": string,"dealId": string | null,"description": string | null,"discountPercent": number | null,"goodFor": string | null,"id": string,"imageUrl": string | null,"isAffiliate": boolean,"isDupeOf": string | null,"mrp": number | null,"price": number | null,"productId": string | null,"quantity": string | null,"realImageUrl": string | null,"skipIf": string | null,"storeName": string | null,"title": string,"url": string,"urlCheckedAt": string | null,"variant": string | null,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clickCount"?: number,"couponCode"?: string | null,"couponLabel"?: string | null,"createdAt"?: string,"dealId"?: string | null,"description"?: string | null,"discountPercent"?: number | null,"goodFor"?: string | null,"id": string,"imageUrl"?: string | null,"isAffiliate"?: boolean,"isDupeOf"?: string | null,"mrp"?: number | null,"price"?: number | null,"productId"?: string | null,"quantity"?: string | null,"realImageUrl"?: string | null,"skipIf"?: string | null,"storeName"?: string | null,"title": string,"url": string,"urlCheckedAt"?: string | null,"variant"?: string | null,"videoId": string
                  }
                  Update: {
                    "clickCount"?: number,"couponCode"?: string | null,"couponLabel"?: string | null,"createdAt"?: string,"dealId"?: string | null,"description"?: string | null,"discountPercent"?: number | null,"goodFor"?: string | null,"id"?: string,"imageUrl"?: string | null,"isAffiliate"?: boolean,"isDupeOf"?: string | null,"mrp"?: number | null,"price"?: number | null,"productId"?: string | null,"quantity"?: string | null,"realImageUrl"?: string | null,"skipIf"?: string | null,"storeName"?: string | null,"title"?: string,"url"?: string,"urlCheckedAt"?: string | null,"variant"?: string | null,"videoId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ProductLink_dealId_fkey"
      columns: ["dealId"]
isOneToOne: false
      referencedRelation: "Deal"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ProductLink_isDupeOf_fkey"
      columns: ["isDupeOf"]
isOneToOne: false
      referencedRelation: "ProductLink"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ProductLink_productId_fkey"
      columns: ["productId"]
isOneToOne: false
      referencedRelation: "Product"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ProductLink_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ProductLink_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"push_delivery_queue": {
                  Row: {
                    "attempts": number,"channel": string,"created_at": string,"id": string,"last_error": string | null,"next_attempt_at": string,"notification_id": string,"sent_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"notification_id": string,"sent_at"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"notification_id"?: string,"sent_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth_key": string,"created_at": string,"device_name": string | null,"endpoint": string,"id": string,"last_seen_at": string | null,"p256dh": string,"revoked_at": string | null,"updated_at": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_key": string,"created_at"?: string,"device_name"?: string | null,"endpoint": string,"id"?: string,"last_seen_at"?: string | null,"p256dh": string,"revoked_at"?: string | null,"updated_at"?: string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth_key"?: string,"created_at"?: string,"device_name"?: string | null,"endpoint"?: string,"id"?: string,"last_seen_at"?: string | null,"p256dh"?: string,"revoked_at"?: string | null,"updated_at"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_events": {
                  Row: {
                    "created_at": string,"event_type": string,"id": number,"ref_code": string,"referred_id": string | null,"referrer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: never,"ref_code": string,"referred_id"?: string | null,"referrer_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: never,"ref_code"?: string,"referred_id"?: string | null,"referrer_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"Report": {
                  Row: {
                    "admin_note": string | null,"commentId": string | null,"createdAt": string,"creatorId": string | null,"description": string | null,"id": string,"messageId": string | null,"productId": string | null,"profileId": string | null,"reason": string,"reporterId": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"updatedAt": string,"videoId": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"commentId"?: string | null,"createdAt"?: string,"creatorId"?: string | null,"description"?: string | null,"id": string,"messageId"?: string | null,"productId"?: string | null,"profileId"?: string | null,"reason"?: string,"reporterId": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"updatedAt"?: string,"videoId"?: string | null
                  }
                  Update: {
                    "admin_note"?: string | null,"commentId"?: string | null,"createdAt"?: string,"creatorId"?: string | null,"description"?: string | null,"id"?: string,"messageId"?: string | null,"productId"?: string | null,"profileId"?: string | null,"reason"?: string,"reporterId"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"updatedAt"?: string,"videoId"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "Report_productId_fkey"
      columns: ["productId"]
isOneToOne: false
      referencedRelation: "ProductLink"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Report_reporterId_fkey"
      columns: ["reporterId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Report_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Report_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Report_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"Save": {
                  Row: {
                    "createdAt": string,"id": string,"userId": string,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"id": string,"userId": string,"videoId": string
                  }
                  Update: {
                    "createdAt"?: string,"id"?: string,"userId"?: string,"videoId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Save_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Save_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Save_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_product_alerts": {
                  Row: {
                    "active": boolean,"alert_type": string,"created_at": string,"id": number,"product_link_id": string,"target_price": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"alert_type": string,"created_at"?: string,"id"?: never,"product_link_id": string,"target_price"?: string | null,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"alert_type"?: string,"created_at"?: string,"id"?: never,"product_link_id"?: string,"target_price"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_saved_alerts_product_link"
      columns: ["product_link_id"]
isOneToOne: false
      referencedRelation: "ProductLink"
      referencedColumns: ["id"]
    }
                  ]
                },"search_misses": {
                  Row: {
                    "created_at": string,"id": number,"query": string,"resolved_at": string | null,"result_count": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"query": string,"resolved_at"?: string | null,"result_count"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"query"?: string,"resolved_at"?: string | null,"result_count"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"security_events": {
                  Row: {
                    "count": number,"created_at": string,"detail": NonNullable<Json>,"event_type": string,"id": number,"key": string,"scope": string,"updated_at": string,"window_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"created_at"?: string,"detail"?: NonNullable<Json>,"event_type": string,"id"?: never,"key": string,"scope"?: string,"updated_at"?: string,"window_start": number
                  }
                  Update: {
                    "count"?: number,"created_at"?: string,"detail"?: NonNullable<Json>,"event_type"?: string,"id"?: never,"key"?: string,"scope"?: string,"updated_at"?: string,"window_start"?: number
                  }
                  Relationships: [
                    
                  ]
                },"service_warm_status": {
                  Row: {
                    "key": string,"last_warmed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"last_warmed_at"?: string
                  }
                  Update: {
                    "key"?: string,"last_warmed_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"Session": {
                  Row: {
                    "expires": string,"id": string,"sessionToken": string,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires": string,"id": string,"sessionToken": string,"userId": string
                  }
                  Update: {
                    "expires"?: string,"id"?: string,"sessionToken"?: string,"userId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "Session_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"trending_snapshot": {
                  Row: {
                    "data": NonNullable<Json>,"id": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "data": NonNullable<Json>,"id"?: number,"updated_at"?: string
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"id"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"UsageCounter": {
                  Row: {
                    "metric": string,"period": string,"updatedAt": string,"used": number,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "metric": string,"period": string,"updatedAt"?: string,"used"?: number,"userId": string
                  }
                  Update: {
                    "metric"?: string,"period"?: string,"updatedAt"?: string,"used"?: number,"userId"?: string
                  }
                  Relationships: [
                    
                  ]
                },"User": {
                  Row: {
                    "accountStatus": string,"admin_role": string | null,"allowComments": boolean,"autoPublishOverride": string | null,"beautyProfile": Json | null,"bio": string | null,"birthDate": string | null,"contentPreferences": Json | null,"createdAt": string,"deletedAt": string | null,"email": string,"followerCount": number,"followingCount": number,"id": string,"image": string | null,"interestTags": string[] | null,"isAdmin": boolean,"isPrivateAccount": boolean,"isVerified": boolean,"lastLoginAt": string | null,"lastLoginIp": string | null,"lastLoginUa": string | null,"likeCount": number,"mfaEmailEnabled": boolean,"name": string | null,"onboardingCompletedAt": string | null,"onboardingIntent": string | null,"onboardingStep": string | null,"passwordHash": string | null,"pendingPlanChangeAt": string | null,"pendingPlanChangeTo": string | null,"pendingPlanId": string | null,"pendingSinceAt": string | null,"pendingSubscriptionId": string | null,"plan": string,"planRef": string | null,"planRenewsAt": string | null,"planStartedAt": string | null,"planStatus": string,"preferredCategories": string[] | null,"purgeAt": string | null,"referralCode": string | null,"referralCount": number,"referredBy": string | null,"restoreSnapshot": Json | null,"role": string,"previous_role": string | null,"showActivityStatus": boolean,"showLikedVideos": boolean,"totpConfirmedAt": string | null,"totpEnabled": boolean,"totpRecoveryCodes": NonNullable<Json>,"totpSecret": string | null,"updatedAt": string,"username": string,"videoCount": number,"videoVisibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accountStatus"?: string,"admin_role"?: string | null,"allowComments"?: boolean,"autoPublishOverride"?: string | null,"beautyProfile"?: Json | null,"bio"?: string | null,"birthDate"?: string | null,"contentPreferences"?: Json | null,"createdAt"?: string,"deletedAt"?: string | null,"email": string,"followerCount"?: number,"followingCount"?: number,"id": string,"image"?: string | null,"interestTags"?: string[] | null,"isAdmin"?: boolean,"isPrivateAccount"?: boolean,"isVerified"?: boolean,"lastLoginAt"?: string | null,"lastLoginIp"?: string | null,"lastLoginUa"?: string | null,"likeCount"?: number,"mfaEmailEnabled"?: boolean,"name"?: string | null,"onboardingCompletedAt"?: string | null,"onboardingIntent"?: string | null,"onboardingStep"?: string | null,"passwordHash"?: string | null,"pendingPlanChangeAt"?: string | null,"pendingPlanChangeTo"?: string | null,"pendingPlanId"?: string | null,"pendingSinceAt"?: string | null,"pendingSubscriptionId"?: string | null,"plan"?: string,"planRef"?: string | null,"planRenewsAt"?: string | null,"planStartedAt"?: string | null,"planStatus"?: string,"preferredCategories"?: string[] | null,"purgeAt"?: string | null,"referralCode"?: string | null,"referralCount"?: number,"referredBy"?: string | null,"restoreSnapshot"?: Json | null,"role"?: string,"previous_role"?: string | null,"showActivityStatus"?: boolean,"showLikedVideos"?: boolean,"totpConfirmedAt"?: string | null,"totpEnabled"?: boolean,"totpRecoveryCodes"?: NonNullable<Json>,"totpSecret"?: string | null,"updatedAt": string,"username": string,"videoCount"?: number,"videoVisibility"?: string
                  }
                  Update: {
                    "accountStatus"?: string,"admin_role"?: string | null,"allowComments"?: boolean,"autoPublishOverride"?: string | null,"beautyProfile"?: Json | null,"bio"?: string | null,"birthDate"?: string | null,"contentPreferences"?: Json | null,"createdAt"?: string,"deletedAt"?: string | null,"email"?: string,"followerCount"?: number,"followingCount"?: number,"id"?: string,"image"?: string | null,"interestTags"?: string[] | null,"isAdmin"?: boolean,"isPrivateAccount"?: boolean,"isVerified"?: boolean,"lastLoginAt"?: string | null,"lastLoginIp"?: string | null,"lastLoginUa"?: string | null,"likeCount"?: number,"mfaEmailEnabled"?: boolean,"name"?: string | null,"onboardingCompletedAt"?: string | null,"onboardingIntent"?: string | null,"onboardingStep"?: string | null,"passwordHash"?: string | null,"pendingPlanChangeAt"?: string | null,"pendingPlanChangeTo"?: string | null,"pendingPlanId"?: string | null,"pendingSinceAt"?: string | null,"pendingSubscriptionId"?: string | null,"plan"?: string,"planRef"?: string | null,"planRenewsAt"?: string | null,"planStartedAt"?: string | null,"planStatus"?: string,"preferredCategories"?: string[] | null,"purgeAt"?: string | null,"referralCode"?: string | null,"referralCount"?: number,"referredBy"?: string | null,"restoreSnapshot"?: Json | null,"role"?: string,"previous_role"?: string | null,"showActivityStatus"?: boolean,"showLikedVideos"?: boolean,"totpConfirmedAt"?: string | null,"totpEnabled"?: boolean,"totpRecoveryCodes"?: NonNullable<Json>,"totpSecret"?: string | null,"updatedAt"?: string,"username"?: string,"videoCount"?: number,"videoVisibility"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_agreement_acceptances": {
                  Row: {
                    "acceptance_method": string,"accepted_at": string,"decision": string,"decided_at": string,"document_id": string,"document_version_id": string,"id": string,"ip_address": string | null,"source": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acceptance_method"?: string,"accepted_at"?: string,"decision"?: string,"decided_at"?: string,"document_id": string,"document_version_id": string,"id"?: string,"ip_address"?: string | null,"source"?: string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "acceptance_method"?: string,"accepted_at"?: string,"decision"?: string,"decided_at"?: string,"document_id"?: string,"document_version_id"?: string,"id"?: string,"ip_address"?: string | null,"source"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_agreement_acceptances_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "legal_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_agreement_acceptances_document_version_id_fkey"
      columns: ["document_version_id"]
isOneToOne: false
      referencedRelation: "legal_document_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_agreement_acceptances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"user_consents": {
                  Row: {
                    "denied_at": string | null,"granted_at": string,"id": string,"policy_version_id": string | null,"purpose": string,"status": string,"updated_at": string,"user_id": string,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "denied_at"?: string | null,"granted_at"?: string,"id"?: string,"policy_version_id"?: string | null,"purpose": string,"status"?: string,"updated_at"?: string,"user_id": string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "denied_at"?: string | null,"granted_at"?: string,"id"?: string,"policy_version_id"?: string | null,"purpose"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"service_legal_enforcement": {
                  Row: {
                    "created_at": string,"created_by": string | null,"document_id": string,"enabled": boolean,"service": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"document_id": string,"enabled"?: boolean,"service": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"document_id"?: string,"enabled"?: boolean,"service"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_legal_history": {
                  Row: {
                    "acceptance_method": string,"category": string | null,"content_hash": string | null,"created_at": string,"decision": string | null,"document_id": string | null,"document_version_id": string | null,"event_scope": string,"id": number,"ip_address": string | null,"policy_version_id": string | null,"purpose": string | null,"record_type": string,"request_key": string | null,"source": string,"status": string | null,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acceptance_method": string,"category"?: string | null,"content_hash"?: string | null,"created_at"?: string,"decision"?: string | null,"document_id"?: string | null,"document_version_id"?: string | null,"id"?: number,"ip_address"?: string | null,"policy_version_id"?: string | null,"purpose"?: string | null,"record_type": string,"request_key"?: string | null,"source": string,"status"?: string | null,"user_agent"?: string | null,"user_id": string
                  }
                  Update: never
                  Relationships: [
                    
                  ]
                },"user_notice_acknowledgements": {
                  Row: {
                    "ack_method": string | null,"ack_source": string | null,"acknowledged_at": string | null,"document_id": string,"document_version_id": string,"first_presented_at": string | null,"last_presented_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ack_method"?: string | null,"ack_source"?: string | null,"acknowledged_at"?: string | null,"document_id": string,"document_version_id": string,"first_presented_at"?: string | null,"last_presented_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "ack_method"?: string | null,"ack_source"?: string | null,"acknowledged_at"?: string | null,"last_presented_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_notification_preferences": {
                  Row: {
                    "brand_opportunities": boolean | null,"comments": boolean | null,"created_at": string,"creator_updates": boolean | null,"followers": boolean | null,"legal_updates_email": boolean,"legal_updates_push": boolean,"legal_updates_sms": boolean,"likes": boolean | null,"marketing_email": boolean,"mentions": boolean | null,"platform_updates": boolean | null,"price_drops": boolean | null,"product_updates": boolean | null,"product_updates_email": boolean,"security_alerts": boolean | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_opportunities"?: boolean | null,"comments"?: boolean | null,"created_at"?: string,"creator_updates"?: boolean | null,"followers"?: boolean | null,"legal_updates_email"?: boolean,"legal_updates_push"?: boolean,"legal_updates_sms"?: boolean,"likes"?: boolean | null,"marketing_email"?: boolean,"mentions"?: boolean | null,"platform_updates"?: boolean | null,"price_drops"?: boolean | null,"product_updates"?: boolean | null,"product_updates_email"?: boolean,"security_alerts"?: boolean | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "brand_opportunities"?: boolean | null,"comments"?: boolean | null,"created_at"?: string,"creator_updates"?: boolean | null,"followers"?: boolean | null,"legal_updates_email"?: boolean,"legal_updates_push"?: boolean,"legal_updates_sms"?: boolean,"likes"?: boolean | null,"marketing_email"?: boolean,"mentions"?: boolean | null,"platform_updates"?: boolean | null,"price_drops"?: boolean | null,"product_updates"?: boolean | null,"product_updates_email"?: boolean,"security_alerts"?: boolean | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"user_orphan_backup_20260926": {
                  Row: {
                    "accountStatus": string | null,"admin_role": string | null,"allowComments": boolean | null,"beautyProfile": Json | null,"bio": string | null,"birthDate": string | null,"contentPreferences": Json | null,"createdAt": string | null,"deletedAt": string | null,"email": string | null,"followerCount": number | null,"followingCount": number | null,"id": string | null,"image": string | null,"isAdmin": boolean | null,"isPrivateAccount": boolean | null,"isVerified": boolean | null,"lastLoginAt": string | null,"lastLoginIp": string | null,"lastLoginUa": string | null,"likeCount": number | null,"mfaEmailEnabled": boolean | null,"name": string | null,"onboardingCompletedAt": string | null,"onboardingStep": string | null,"passwordHash": string | null,"pendingPlanId": string | null,"pendingSinceAt": string | null,"pendingSubscriptionId": string | null,"plan": string | null,"planRef": string | null,"planRenewsAt": string | null,"planStartedAt": string | null,"planStatus": string | null,"preferredCategories": string[] | null,"purgeAt": string | null,"referralCode": string | null,"referralCount": number | null,"referredBy": string | null,"restoreSnapshot": Json | null,"role": string | null,"showActivityStatus": boolean | null,"showLikedVideos": boolean | null,"totpConfirmedAt": string | null,"totpEnabled": boolean | null,"totpRecoveryCodes": Json | null,"totpSecret": string | null,"updatedAt": string | null,"username": string | null,"videoCount": number | null,"videoVisibility": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accountStatus"?: string | null,"admin_role"?: string | null,"allowComments"?: boolean | null,"beautyProfile"?: Json | null,"bio"?: string | null,"birthDate"?: string | null,"contentPreferences"?: Json | null,"createdAt"?: string | null,"deletedAt"?: string | null,"email"?: string | null,"followerCount"?: number | null,"followingCount"?: number | null,"id"?: string | null,"image"?: string | null,"isAdmin"?: boolean | null,"isPrivateAccount"?: boolean | null,"isVerified"?: boolean | null,"lastLoginAt"?: string | null,"lastLoginIp"?: string | null,"lastLoginUa"?: string | null,"likeCount"?: number | null,"mfaEmailEnabled"?: boolean | null,"name"?: string | null,"onboardingCompletedAt"?: string | null,"onboardingStep"?: string | null,"passwordHash"?: string | null,"pendingPlanId"?: string | null,"pendingSinceAt"?: string | null,"pendingSubscriptionId"?: string | null,"plan"?: string | null,"planRef"?: string | null,"planRenewsAt"?: string | null,"planStartedAt"?: string | null,"planStatus"?: string | null,"preferredCategories"?: string[] | null,"purgeAt"?: string | null,"referralCode"?: string | null,"referralCount"?: number | null,"referredBy"?: string | null,"restoreSnapshot"?: Json | null,"role"?: string | null,"showActivityStatus"?: boolean | null,"showLikedVideos"?: boolean | null,"totpConfirmedAt"?: string | null,"totpEnabled"?: boolean | null,"totpRecoveryCodes"?: Json | null,"totpSecret"?: string | null,"updatedAt"?: string | null,"username"?: string | null,"videoCount"?: number | null,"videoVisibility"?: string | null
                  }
                  Update: {
                    "accountStatus"?: string | null,"admin_role"?: string | null,"allowComments"?: boolean | null,"beautyProfile"?: Json | null,"bio"?: string | null,"birthDate"?: string | null,"contentPreferences"?: Json | null,"createdAt"?: string | null,"deletedAt"?: string | null,"email"?: string | null,"followerCount"?: number | null,"followingCount"?: number | null,"id"?: string | null,"image"?: string | null,"isAdmin"?: boolean | null,"isPrivateAccount"?: boolean | null,"isVerified"?: boolean | null,"lastLoginAt"?: string | null,"lastLoginIp"?: string | null,"lastLoginUa"?: string | null,"likeCount"?: number | null,"mfaEmailEnabled"?: boolean | null,"name"?: string | null,"onboardingCompletedAt"?: string | null,"onboardingStep"?: string | null,"passwordHash"?: string | null,"pendingPlanId"?: string | null,"pendingSinceAt"?: string | null,"pendingSubscriptionId"?: string | null,"plan"?: string | null,"planRef"?: string | null,"planRenewsAt"?: string | null,"planStartedAt"?: string | null,"planStatus"?: string | null,"preferredCategories"?: string[] | null,"purgeAt"?: string | null,"referralCode"?: string | null,"referralCount"?: number | null,"referredBy"?: string | null,"restoreSnapshot"?: Json | null,"role"?: string | null,"showActivityStatus"?: boolean | null,"showLikedVideos"?: boolean | null,"totpConfirmedAt"?: string | null,"totpEnabled"?: boolean | null,"totpRecoveryCodes"?: Json | null,"totpSecret"?: string | null,"updatedAt"?: string | null,"username"?: string | null,"videoCount"?: number | null,"videoVisibility"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"VerificationRequest": {
                  Row: {
                    "id": string,"userId": string,"type": string,"status": string,"brandProfileId": string | null,"evidenceRef": string,"documentType": string | null,"adminNote": string | null,"feedback": string | null,"reviewedById": string | null,"reviewedAt": string | null,"revokedAt": string | null,"revokedById": string | null,"createdAt": string,"updatedAt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"userId": string,"type": string,"status"?: string,"brandProfileId"?: string | null,"evidenceRef": string,"documentType"?: string | null,"adminNote"?: string | null,"feedback"?: string | null,"reviewedById"?: string | null,"reviewedAt"?: string | null,"revokedAt"?: string | null,"revokedById"?: string | null,"createdAt"?: string,"updatedAt"?: string
                  }
                  Update: {
                    "id"?: string,"userId"?: string,"type"?: string,"status"?: string,"brandProfileId"?: string | null,"evidenceRef"?: string,"documentType"?: string | null,"adminNote"?: string | null,"feedback"?: string | null,"reviewedById"?: string | null,"reviewedAt"?: string | null,"revokedAt"?: string | null,"revokedById"?: string | null,"createdAt"?: string,"updatedAt"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "VerificationRequest_userId_fkey"
      columns: ["userId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "VerificationRequest_brandProfileId_fkey"
      columns: ["brandProfileId"]
isOneToOne: false
      referencedRelation: "BrandProfile"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "VerificationRequest_reviewedById_fkey"
      columns: ["reviewedById"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "VerificationRequest_revokedById_fkey"
      columns: ["revokedById"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"VerificationToken": {
                  Row: {
                    "expires": string,"identifier": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires": string,"identifier": string,"token": string
                  }
                  Update: {
                    "expires"?: string,"identifier"?: string,"token"?: string
                  }
                  Relationships: [
                    
                  ]
                },"Video": {
                  Row: {
                    "assetFingerprint": string | null,"audience": string,"autoPublishedAt": string | null,"autoPublishSample": boolean,"bunny_deleted": boolean | null,"bunny_guid": string | null,"captionFingerprint": string | null,"captionUrl": string | null,"categoryId": string,"commentCount": number,"concerns": (string)[],"contentType": string,"coverFingerprint": string | null,"createdAt": string,"creatorId": string,"deletedAt": string | null,"description": string | null,"disclosure": string | null,"duration": number | null,"id": string,"isFeatured": boolean,"likeCount": number,"moderatedAt": string | null,"moderationDecision": string | null,"moderationLabels": Json | null,"moderationReasons": (string)[],"priceBand": string | null,"rejectionReason": string | null,"reuploadMatch": boolean,"riskScore": number,"saveCount": number,"shareCount": number,"skinTypes": (string)[],"status": string,"thumbnailUrl": string | null,"title": string,"transcodeFinishedAt": string | null,"updatedAt": string,"videoUrl": string,"viewCount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assetFingerprint"?: string | null,"audience"?: string,"autoPublishedAt"?: string | null,"autoPublishSample"?: boolean,"bunny_deleted"?: boolean | null,"bunny_guid"?: string | null,"captionFingerprint"?: string | null,"captionUrl"?: string | null,"categoryId": string,"commentCount"?: number,"concerns"?: (string)[],"contentType"?: string,"coverFingerprint"?: string | null,"createdAt"?: string,"creatorId": string,"deletedAt"?: string | null,"description"?: string | null,"disclosure"?: string | null,"duration"?: number | null,"id": string,"isFeatured"?: boolean,"likeCount"?: number,"moderatedAt"?: string | null,"moderationDecision"?: string | null,"moderationLabels"?: Json | null,"moderationReasons"?: (string)[],"priceBand"?: string | null,"rejectionReason"?: string | null,"reuploadMatch"?: boolean,"riskScore"?: number,"saveCount"?: number,"shareCount"?: number,"skinTypes"?: (string)[],"status"?: string,"thumbnailUrl"?: string | null,"title": string,"transcodeFinishedAt"?: string | null,"updatedAt": string,"videoUrl": string,"viewCount"?: number
                  }
                  Update: {
                    "assetFingerprint"?: string | null,"audience"?: string,"autoPublishedAt"?: string | null,"autoPublishSample"?: boolean,"bunny_deleted"?: boolean | null,"bunny_guid"?: string | null,"captionFingerprint"?: string | null,"captionUrl"?: string | null,"categoryId"?: string,"commentCount"?: number,"concerns"?: (string)[],"contentType"?: string,"coverFingerprint"?: string | null,"createdAt"?: string,"creatorId"?: string,"deletedAt"?: string | null,"description"?: string | null,"disclosure"?: string | null,"duration"?: number | null,"id"?: string,"isFeatured"?: boolean,"likeCount"?: number,"moderatedAt"?: string | null,"moderationDecision"?: string | null,"moderationLabels"?: Json | null,"moderationReasons"?: (string)[],"priceBand"?: string | null,"rejectionReason"?: string | null,"reuploadMatch"?: boolean,"riskScore"?: number,"saveCount"?: number,"shareCount"?: number,"skinTypes"?: (string)[],"status"?: string,"thumbnailUrl"?: string | null,"title"?: string,"transcodeFinishedAt"?: string | null,"updatedAt"?: string,"videoUrl"?: string,"viewCount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "Video_categoryId_fkey"
      columns: ["categoryId"]
isOneToOne: false
      referencedRelation: "Category"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "Video_creatorId_fkey"
      columns: ["creatorId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                },"VideoHashtag": {
                  Row: {
                    "createdAt": string,"hashtagId": string,"videoId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "createdAt"?: string,"hashtagId": string,"videoId": string
                  }
                  Update: {
                    "createdAt"?: string,"hashtagId"?: string,"videoId"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "VideoHashtag_hashtagId_fkey"
      columns: ["hashtagId"]
isOneToOne: false
      referencedRelation: "Hashtag"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "VideoHashtag_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "Video"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "VideoHashtag_videoId_fkey"
      columns: ["videoId"]
isOneToOne: false
      referencedRelation: "videos_pending_bunny_delete"
      referencedColumns: ["id"]
    }
                  ]
                },"VideoUpload": {
                  Row: {
                    "assetFingerprint": string | null,"createdAt": string,"expiresAt": string | null,"guid": string,"idempotency_key": string | null,"status": string,"transcodeFinishedAt": string | null,"userId": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assetFingerprint"?: string | null,"createdAt"?: string,"expiresAt"?: string | null,"guid": string,"idempotency_key"?: string | null,"status"?: string,"transcodeFinishedAt"?: string | null,"userId": string
                  }
                  Update: {
                    "assetFingerprint"?: string | null,"createdAt"?: string,"expiresAt"?: string | null,"guid"?: string,"idempotency_key"?: string | null,"status"?: string,"transcodeFinishedAt"?: string | null,"userId"?: string
                  }
                  Relationships: [
                    
                  ]
                },"waitlist": {
                  Row: {
                    "created_at": string,"email": string,"follow_up_answer": boolean | null,"id": number,"source": string | null,"variant": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"follow_up_answer"?: boolean | null,"id"?: never,"source"?: string | null,"variant"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"follow_up_answer"?: boolean | null,"id"?: never,"source"?: string | null,"variant"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"watch_progress": {
                  Row: {
                    "pct": number,"seconds_watched": number,"updated_at": string,"video_id": string,"viewer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "pct"?: number,"seconds_watched"?: number,"updated_at"?: string,"video_id": string,"viewer_id": string
                  }
                  Update: {
                    "pct"?: number,"seconds_watched"?: number,"updated_at"?: string,"video_id"?: string,"viewer_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"webhook_events": {
                  Row: {
                    "created_at": string,"error_message": string | null,"fingerprint": string | null,"id": string,"payload": NonNullable<Json>,"provider_event_id": string | null,"resolved": boolean,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error_message"?: string | null,"fingerprint"?: string | null,"id"?: string,"payload": NonNullable<Json>,"provider_event_id"?: string | null,"resolved"?: boolean,"source": string
                  }
                  Update: {
                    "created_at"?: string,"error_message"?: string | null,"fingerprint"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"provider_event_id"?: string | null,"resolved"?: boolean,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "product_questions_public": {
                  Row: {
                    "answer": string | null,"createdAt": string | null,"id": string | null,"productId": string | null,"question": string | null,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                             "answer"?: string | null,"createdAt"?: string | null,"id"?: string | null,"productId"?: string | null,"question"?: string | null,"username"?: string | null
                           }
                        Update: {
                           "answer"?: string | null,"createdAt"?: string | null,"id"?: string | null,"productId"?: string | null,"question"?: string | null,"username"?: string | null
                         }
                        Relationships: [
                    
                  ]
                },
            "videos_pending_bunny_delete": {
                  Row: {
                    "bunny_guid": string | null,"creatorId": string | null,"deletedAt": string | null,"id": string | null,"videoUrl": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "bunny_guid"?: string | null,"creatorId"?: string | null,"deletedAt"?: string | null,"id"?: string | null,"videoUrl"?: string | null
                         }
                        Update: {
                           "bunny_guid"?: string | null,"creatorId"?: string | null,"deletedAt"?: string | null,"id"?: string | null,"videoUrl"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "Video_creatorId_fkey"
      columns: ["creatorId"]
isOneToOne: false
      referencedRelation: "User"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_elite_offer":
{ Args: { "p_id": string }; Returns: Json
                           },
"approve_notification_campaign":
{ Args: { "p_campaign_id": string }; Returns: boolean
                            },
"brand_dashboard_stats":
{ Args: { "p_since": string,"p_user_id": string }; Returns: Json
                            },
"brand_deal_stats":
{ Args: { "p_since": string,"p_user_id": string }; Returns: Json
                            },
"cancel_notification_campaign":
{ Args: { "p_campaign_id": string }; Returns: boolean
                            },
"creator_insights":
{ Args: { "p_days"?: number,"p_user_id": string }; Returns: Json
                            },
"create_notification_campaign":
{ Args: { "p_audience"?: string,"p_batch_size"?: number,"p_body": string,"p_destination"?: string,"p_expires_at"?: string,"p_schedule_at"?: string,"p_throttle_ms"?: number,"p_timezone"?: string,"p_title": string,"p_user_ids"?: (string)[] }; Returns: string
                            },
"list_notification_campaigns":
{ Args: Record<PropertyKey, never>; Returns: {
              "approved_by": string | null,"audience": string,"batch_size": number,"created_at": string,"created_by": string,"id": string,"schedule_at": string | null,"status": string,"title": string
            }[]
                            },
"process_notification_campaigns":
{ Args: { "p_batch"?: number }; Returns: number
                            },
"schedule_notification_campaign":
{ Args: { "p_campaign_id": string,"p_schedule_at": string,"p_timezone"?: string }; Returns: boolean
                            },
"submit_notification_campaign":
{ Args: { "p_campaign_id": string }; Returns: boolean
                            },
"accept_legal_version":
{ Args: { "p_acceptance_method"?: string,"p_document_id": string,"p_request_id"?: string | null,"p_source"?: string,"p_version_id": string }; Returns: Json
                           },
"acknowledge_legal_update":
{ Args: { "p_notification_id": string }; Returns: Json
                           },
"apply_bunny_transcode_event":
{ Args: { "p_asset_fingerprint": string | null,"p_broken": boolean,"p_error_message": string | null,"p_fingerprint": string,"p_guid": string,"p_payload": Json,"p_resolved": boolean,"p_rpc_secret": string }; Returns: Json
                            },
"claim_comment_idempotency":
{ Args: { "p_key": string,"p_user_id": string }; Returns: Json
                            },
"finalize_comment_idempotency":
{ Args: { "p_key": string,"p_response": Json }; Returns: undefined
                            },
"run_video_retention":
{ Args: Record<PropertyKey, never>; Returns: Json
                            },
"claim_feedback_request":
{ Args: { "p_key": string,"p_user_id": string }; Returns: boolean
                            },
"add_comment":
{ Args: { "p_text": string,"p_video_id": string }; Returns: Json
                           },
"admin_brand_event_counts":
{ Args: { "p_product_ids": (string)[] }; Returns: {
              "event_count": number,"event_type": string,"product_link_id": string
            }[]
                           },
"admin_dau_by_day":
{ Args: { "p_start": string }; Returns: {
              "dau": number,"day": string
            }[]
                           },
"admin_funnel_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "event_count": number,"event_type": string,"video_id": string
            }[]
                           },
"admin_total_view_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_watch_avg":
{ Args: { "p_video_ids": (string)[] }; Returns: {
              "avg_pct": number,"video_id": string,"watch_count": number
            }[]
                           },
"apply_plan_event":
{ Args: { "p_actor"?: string,"p_event": string,"p_meta"?: Json,"p_provider_ref"?: string,"p_reason"?: string,"p_renews_at"?: string,"p_to_plan"?: string,"p_to_status"?: string,"p_user_id": string }; Returns: Json
                           },
"apply_subscription_event_with_pending_clear":
{ Args: { "p_actor"?: string,"p_event": string,"p_meta"?: Json,"p_provider_ref"?: string,"p_reason"?: string,"p_to_plan"?: string,"p_to_status"?: string,"p_user_id": string }; Returns: Json
                            },
"approve_creator_application":
{ Args: { "p_admin_user_id": string,"p_application_id": string }; Returns: Json
                           },
"approve_legal_version":
{ Args: { "p_actor_id": string,"p_version_id": string }; Returns: Json
                           },
"archive_legal_version":
{ Args: { "p_actor_id": string,"p_version_id": string }; Returns: Json
                           },
"archive_read_notifications":
{ Args: { "p_older_than": string }; Returns: number
                           },
"assign_tags_to_video":
{ Args: { "p_tags": (string)[],"p_video_id": string }; Returns: undefined
                           },
"block_user":
{ Args: { "p_blocked_id": string }; Returns: undefined
                           },
"brand_profile_complete":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"cancel_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"check_scaling_thresholds":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_username_available":
{ Args: { "p_username": string }; Returns: boolean
                           },
"claim_referral":
{ Args: { "p_ref_code": string }; Returns: Json
                           },
"clear_watch_history":
{ Args: Record<PropertyKey, never>; Returns: Json
                            },
"claim_subscription_alert":
{ Args: { "p_body": string,"p_data": Json,"p_kind": string,"p_title": string,"p_user_id": string,"p_window_start": string }; Returns: boolean
                           },
"cleanup_interaction_events_90d":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"cleanup_platform_events":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"cleanup_push_queue":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"complete_my_onboarding":
{ Args: { "p_auth_meta"?: Json,"p_categories"?: string[],"p_content_preferences"?: Json,"p_profile"?: Json,"p_username"?: string }; Returns: string
                           },
"consume_mfa_recovery_code":
{ Args: { "p_code_hash": string,"p_user_id": string }; Returns: Json
                           },
"create_upload_session":
{ Args: { "p_daily_limit": number,"p_guid": string,"p_idempotency_key": string | null,"p_plan_limit": number,"p_user_id": string }; Returns: Json
                           },
"deactivate_my_account":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"deal_in_window":
{ Args: { "p_ends": string,"p_starts": string,"p_status": string }; Returns: boolean
                           },
"get_deal_quota":
{ Args: { "p_user_id": string }; Returns: { "remaining": number,"limit": number,"used": number }
                           },
"get_category_slots":
{ Args: { "p_category_slug": string }; Returns: {
              "available": number,"total": number,"brandId": string
            }
                           },
"mark_deal_used":
{ Args: { "p_category_slug": string,"p_user_id": string }; Returns: undefined
                           },
"release_deal_post":
{ Args: { "p_category_slug": string,"p_user_id": string }; Returns: undefined
                           },
"reserve_deal_post":
{ Args: { "p_category_slug": string,"p_user_id": string }; Returns: string
                           },
"decide_elite_request":
{ Args: { "p_admin"?: string,"p_decision": string,"p_duration_days"?: number,"p_feedback"?: string,"p_id": string }; Returns: Json
                           },
"decide_promotion_request":
{ Args: { "p_approve": boolean,"p_decided_by": string,"p_decision_note"?: string,"p_request_id": string }; Returns: Json
                           },
"decline_elite_offer":
{ Args: { "p_id": string }; Returns: Json
                           },
"delete_comment":
{ Args: { "p_comment_id": string }; Returns: undefined
                           },
"delete_my_video":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"expire_deals":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_video_upload_sessions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"find_user_by_plan_ref":
{ Args: { "p_provider_ref": string }; Returns: {
              "plan": string,"renews_at": string,"status": string,"user_id": string
            }[]
                           },
"get_blocked_user_ids":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_brands_data":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"get_categories_with_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_connection_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_creator_analytics":
{ Args: { "p_days"?: number,"p_from"?: string,"p_to"?: string }; Returns: Json
                           },
"get_creators_data":
{ Args: { "p_limit"?: number,"p_q"?: string }; Returns: Json
                           },
"get_deals":
{ Args: { "p_category"?: string,"p_limit"?: number,"p_offset"?: number,"p_q"?: string }; Returns: {
              "brand_image": string,"brand_name": string,"brand_username": string,"brand_verified": boolean,"brandId": string,"couponCode": string,"createdAt": string,"description": string,"discountPercent": number,"endsAt": string,"id": string,"imageUrl": string,"mrp": number,"salePrice": number,"tapCount": number,"title": string,"url": string,"viewCount": number
            }[]
                           },
"get_feed_videos":
{ Args: { "p_category_slug"?: string,"p_creator_id"?: string,"p_creator_ids"?: (string)[],"p_cursor_id"?: string,"p_cursor_ts"?: string,"p_limit"?: number,"p_viewer_id"?: string }; Returns: Json
                           },
"get_feed_videos_ranked":
{ Args: { "p_category_slug"?: string,"p_creator_id"?: string,"p_creator_ids"?: (string)[],"p_cursor_id"?: string,"p_cursor_score"?: number,"p_cursor_ts"?: string,"p_limit"?: number,"p_viewer_id"?: string }; Returns: Json
                           },
"get_followers":
{ Args: { "p_cursor"?: string,"p_limit"?: number,"p_user_id": string }; Returns: Json
                           },
"get_following":
{ Args: { "p_cursor"?: string,"p_limit"?: number,"p_user_id": string }; Returns: Json
                           },
"get_hashtag_detail":
{ Args: { "p_tag"?: string }; Returns: Json
                           },
"get_legal_document":
{ Args: { "p_slug": string }; Returns: Json
                           },
"complete_google_profile":
{ Args: { "p_name": string, "p_username": string, "p_birth_date": string, "p_guardian_consent"?: boolean }; Returns: Json
                           },
"get_me_data":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"needs_profile_setup":
{ Args: Record<string, never>; Returns: boolean
                           },
"park_orphaned_profiles":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_account_paths":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_account_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_auth_profile":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"id": string,"image": string,"isAdmin": boolean,"isVerified": boolean,"name": string,"role": string,"username": string
            }[]
                           },
"get_my_blocked_users":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_brand_application":
{ Args: Record<PropertyKey, never>; Returns: {
              "brandName": string,"category": string,"contactEmail": string,"createdAt": string,"id": string,"pitch": string,"rejectionReason": string,"reviewedAt": string,"status": string,"updatedAt": string,"website": string
            }[]
                           },
"get_my_consents":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_creator_application":
{ Args: Record<PropertyKey, never>; Returns: {
              "audienceSize": string | null,"bio": string | null,"categoryId": string | null,"categoryName": string | null,"contentFormats": string[] | null,"contentLanguages": string[] | null,"contentSampleType": string | null,"contentSampleUrl": string | null,"createdAt": string,"displayName": string,"equipment": string | null,"id": string,"instagramHandle": string | null,"motivation": string | null,"portfolioUrls": string[] | null,"productExperience": string | null,"publishFrequency": string | null,"rejectionReason": string | null,"reviewedAt": string | null,"status": string,"tagline": string | null,"updatedAt": string,"websiteUrl": string | null,"youtubeHandle": string | null
            }[]
                           },
"get_my_elite_grant":
{ Args: Record<PropertyKey, never>; Returns: {
              "createdAt": string,"decidedAt": string | null,"decisionBy": string | null,"durationDays": number | null,"feedback": string | null,"grantedAt": string | null,"grantedById": string | null,"id": string,"note": string | null,"priorPlan": string | null,"priorStatus": string | null,"state": string,"userId": string,"validUntil": string | null
            }[]
                           },
"get_my_flow_state":
{ Args: Record<PropertyKey, never>; Returns: {
              "applicationStatus": string,"beautyProfile": Json,"contentPreferences": Json,"creatorProfileComplete": boolean,"email": string,"image": string,"isAdmin": boolean,"isVerified": boolean,"name": string,"onboardingCompletedAt": string,"onboardingStep": string,"plan": string,"planRenewsAt": string,"planStatus": string,"role": string,"userId": string,"username": string
            }[]
                           },
"get_my_following_ids":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_legal_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_mfa_state":
{ Args: Record<PropertyKey, never>; Returns: {
              "emailOtpEnabled": boolean,"totpEnabled": boolean
            }[]
                           },
"get_campaign_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "accepted": bigint,"campaign_id": string,"clicked": bigint,"created_at": string,"deliveries": bigint,"failed": bigint,"inapp_read": bigint,"notifications": bigint,"opened": bigint,"status": string,"title": string
            }[]
                            },
"get_my_quiet_hours":
{ Args: Record<PropertyKey, never>; Returns: Json
                            },
"notification_quiet_hours_next_allowed":
{ Args: { "p_type"?: string,"p_user_id": string }; Returns: Json
                            },
"set_my_quiet_hours":
{ Args: { "p_days"?: (number)[],"p_enabled": boolean,"p_end_minute"?: number,"p_exempt_types"?: (string)[],"p_start_minute"?: number,"p_timezone"?: string }; Returns: Json
                            },
"get_my_notification_preferences":
{ Args: Record<PropertyKey, never>; Returns: {
              "brand_opportunities": boolean,"comments": boolean,"creator_updates": boolean,"followers": boolean,"legal_updates_push": boolean,"likes": boolean,"marketing_email": boolean,"mentions": boolean,"platform_updates": boolean,"price_drops": boolean,"product_updates": boolean,"security_alerts": boolean
            }[]
                           },
"get_my_privacy":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_push_subscriptions":
{ Args: Record<PropertyKey, never>; Returns: {
              "auth_key": string,
"created_at": string,
"device_name": string | null,
"endpoint": string,
"id": string,
"last_seen_at": string | null,
"p256dh": string,
"revoked_at": string | null,
"updated_at": string,
"user_agent": string | null,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "push_subscriptions"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_my_video_meta":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"get_my_videos":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"get_my_watch_history":
{ Args: { "p_cursor"?: string,"p_limit"?: number }; Returns: Json
                           },
"get_notification_broadcast_stats":
{ Args: { "p_limit"?: number }; Returns: {
              "audience": number,"body": string,"created_at": string,"inapp_read": number,"inapp_total": number,"notification_id": string,"push_clicked": number,"push_opened": number,"push_sent": number,"title": string
            }[]
                           },
"get_notifications_feed":
{ Args: { "p_cursor_id"?: string,"p_cursor_ts"?: string,"p_limit"?: number }; Returns: Json
                           },
"get_notification_detail":
{ Args: { "p_id": string }; Returns: Json
                           },
"get_notifications_page":
{ Args: { "p_cursor_id"?: string,"p_cursor_ts"?: string,"p_limit"?: number }; Returns: Json
                           },
"get_product_catalog_detail":
{ Args: { "p_product_id": string }; Returns: Json
                           },
"get_product_detail":
{ Args: { "p_product_id": string }; Returns: Json
                           },
"get_products_data":
{ Args: { "p_limit"?: number,"p_q"?: string }; Returns: Json
                           },
"get_public_liked_videos":
{ Args: { "p_cursor"?: string,"p_limit"?: number,"p_user_id": string }; Returns: Json
                           },
"get_public_video_comments":
{ Args: { "p_cursor_id"?: string,"p_cursor_ts"?: string,"p_limit"?: number,"p_video_id": string }; Returns: Json
                           },
"get_retention_cohorts":
{ Args: { "p_weeks"?: number }; Returns: Json
                           },
"get_saved_videos":
{ Args: { "p_cursor"?: string,"p_limit"?: number,"p_user_id": string }; Returns: Json
                           },
"get_scaling_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_sitemap_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_storage_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_suggestions_data":
{ Args: { "p_exclude_ids"?: (string)[],"p_limit"?: number }; Returns: Json
                           },
"get_trending_cached":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_trending_data":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"get_trending_hashtags":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: Json
                           },
"get_unread_notification_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_user_notification_preferences":
{ Args: { "p_user_id": string }; Returns: {
              "brand_opportunities": boolean,"comments": boolean,"creator_updates": boolean,"followers": boolean,"legal_updates_push": boolean,"likes": boolean,"marketing_email": boolean,"mentions": boolean,"platform_updates": boolean,"price_drops": boolean,"product_updates": boolean,"security_alerts": boolean
            }[]
                           },
"get_user_products":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"get_user_profile":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"get_user_profile_by_username":
{ Args: { "p_username": string }; Returns: Json
                           },
"get_user_public_privacy":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"get_user_push_subscriptions":
{ Args: { "p_user_id": string }; Returns: {
              "auth_key": string,
"created_at": string,
"device_name": string | null,
"endpoint": string,
"id": string,
"last_seen_at": string | null,
"p256dh": string,
"revoked_at": string | null,
"updated_at": string,
"user_agent": string | null,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "push_subscriptions"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_vapid_public_key":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_video_analytics":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"get_video_comments":
{ Args: { "p_cursor_id"?: string,"p_cursor_ts"?: string,"p_limit"?: number,"p_video_id": string }; Returns: Json
                           },
"get_video_detail":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"get_video_social_proof":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"get_weekly_trending_videos":
{ Args: { "p_since"?: string }; Returns: Json
                           },
"grant_consent":
{ Args: { "p_policy_version_id"?: string | null,"p_purpose": string,"p_request_id"?: string | null }; Returns: Json
                           },
"increment_share_count":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"increment_views_batch":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"invoke_edge_bunny_cleanup":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_user_blocked":
{ Args: { "p_blocker_id": string,"p_target_id": string }; Returns: boolean
                           },
"join_waitlist":
{ Args: { "p_email": string,"p_source"?: string,"p_variant"?: string }; Returns: Json
                           },
"legal_audience_matches":
{ Args: { "p_audience": string,"p_role": string }; Returns: boolean
                           },
"legal_next_statuses":
{ Args: { "p_status": string }; Returns: (string)[]
                           },
"legal_require_admin":
{ Args: { "p_actor_id": string }; Returns: undefined
                           },
"log_platform_event":
{ Args: { "p_level": string,"p_message": string,"p_meta"?: Json,"p_route": string }; Returns: string
                           },
"mark_push_subscription_expired":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"notification_configuration_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                            },
"plan_status_next":
{ Args: { "p_status": string }; Returns: (string)[]
                           },
"process_push_queue":
{ Args: { "p_batch"?: number }; Returns: {
              "dispatched": boolean,"queued": string
            }[]
                           },
"publish_legal_version":
{ Args: { "p_actor_id"?: string,"p_channels"?: (string)[],"p_effective_at"?: string,"p_version_id": string }; Returns: Json
                           },
"publish_video":
{ Args: { "p_audience"?: string,"p_caption_url"?: string,"p_category_slug": string,"p_concerns"?: (string)[],"p_content_type"?: string,"p_description": string,"p_disclosure"?: string,"p_good_for"?: string,"p_guid": string,"p_hashtags"?: (string)[],"p_is_affiliate"?: boolean,"p_price_band"?: string,"p_product_description"?: string,"p_product_image_url"?: string,"p_product_price"?: string,"p_product_real_image_url"?: string,"p_product_title"?: string,"p_product_url"?: string,"p_products"?: Json,"p_skin_types"?: (string)[],"p_skip_if"?: string,"p_store_name"?: string,"p_thumbnail_url": string,"p_title": string,"p_url_checked"?: boolean,"p_video_url": string }; Returns: Json
                           },
"purge_expired_accounts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"purge_telemetry_90d":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"reactivate_my_account":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"reconcile_subscriptions":
{ Args: { "p_grace"?: string,"p_limit"?: number }; Returns: Json
                           },
"record_commercial_disclosure":
{ Args: { "p_brand_id"?: string,"p_disclosure_type": string,"p_video_id": string }; Returns: Json
                           },
"record_deal_event":
{ Args: { "p_deal_id": string,"p_kind": string }; Returns: boolean
                           },
"record_events_batch":
{ Args: { "p_events": Json }; Returns: number
                           },
"record_events_batch_trusted":
{ Args: { "p_events": Json; "p_viewer_id": string }; Returns: number
                           },
"record_landing_test":
{ Args: { "p_answer"?: string,"p_is_correct"?: boolean,"p_meta"?: Json,"p_test_type": string,"p_variant"?: string }; Returns: Json
                           },
"record_notification_event":
{ Args: { "p_channel"?: string,"p_event_type": string,"p_notification_id": string }; Returns: undefined
                           },
"record_product_click":
{ Args: { "p_product_id": string }; Returns: undefined
                           },
"record_referral_visit":
{ Args: { "p_ref_code": string }; Returns: Json
                           },
"record_search_miss":
{ Args: { "p_query": string,"p_result_count": number,"p_viewer_id": string }; Returns: Json
                           },
"record_service_warm":
{ Args: { "p_key": string }; Returns: undefined
                           },
"refresh_trending_snapshot":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"reject_creator_application":
{ Args: { "p_admin_user_id": string,"p_application_id": string,"p_reason"?: string }; Returns: Json
                           },
"reject_legal_version":
{ Args: { "p_actor_id": string,"p_version_id": string }; Returns: Json
                           },
"release_video_upload":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"request_account_deletion":
{ Args: { "p_reason"?: string }; Returns: Json
                           },
"reserve_video_upload":
{ Args: { "p_limit": number,"p_user_id": string }; Returns: boolean
                           },
"review_brand_application":
{ Args: { "p_admin_user_id": string,"p_decision": string,"p_feedback": string,"p_id": string }; Returns: Json
                           },
"review_identity_verification":
{ Args: { "p_admin_user_id": string,"p_decision": string,"p_feedback": string,"p_id": string }; Returns: Json
                           },
"submit_identity_verification":
{ Args: { "p_brand_profile_id"?: string | null,"p_document_ref": string,"p_document_type": string,"p_type": string }; Returns: Json
                           },
"revoke_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"save_my_creator_profile":
{ Args: { "p_category_id"?: string,"p_display_name": string,"p_social_links"?: Json,"p_tagline"?: string }; Returns: undefined
                           },
"search_all":
{ Args: { "p_category_id"?: string,"p_concern"?: string,"p_content_type"?: string,"p_cursor"?: string,"p_limit"?: number,"p_offset"?: number,"p_price_band"?: string,"p_query"?: string,"p_skin_type"?: string,"p_type"?: string }; Returns: Json
                           },
"security_event_log":
{ Args: { "p_detail"?: Json,"p_event_type": string,"p_key": string,"p_scope": string }; Returns: undefined
                           },
"set_admin_by_token":
{ Args: { "p_email": string,"p_token": string }; Returns: boolean
                           },
"set_my_notification_preferences":
{ Args: { "p_brand_opportunities"?: boolean,"p_comments"?: boolean,"p_creator_updates"?: boolean,"p_followers"?: boolean,"p_legal_updates_push"?: boolean,"p_likes"?: boolean,"p_marketing_email"?: boolean,"p_mentions"?: boolean,"p_platform_updates"?: boolean,"p_price_drops"?: boolean,"p_product_updates"?: boolean,"p_security_alerts"?: boolean }; Returns: undefined
                           },
"set_my_onboarding_intent":
{ Args: { "p_intent": string }; Returns: undefined
                           },
"set_my_onboarding_step":
{ Args: { "p_step": string }; Returns: undefined
                           },
"set_notification_preferences":
{ Args: { "p_prefs": Json }; Returns: Json
                           },
"snapshot_metrics":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"submit_brand_application":
{ Args: { "p_brand_name": string,"p_category": string,"p_contact_email": string,"p_pitch": string,"p_user_id": string,"p_website": string }; Returns: Json
                           },
"submit_creator_application_v2":
{ Args: { "p_data": Json }; Returns: Json
                           },
"submit_elite_request":
{ Args: { "p_note"?: string }; Returns: Json
                           },
"submit_review_legal_version":
{ Args: { "p_actor_id": string,"p_version_id": string }; Returns: Json
                           },
"subscription_consistency_report":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"toggle_follow":
{ Args: { "p_target_user_id": string }; Returns: Json
                           },
"toggle_like":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"toggle_save":
{ Args: { "p_video_id": string }; Returns: Json
                           },
"touch_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"unaccent":
{ Args: { "": string }; Returns: string
                           },
"unblock_user":
{ Args: { "p_blocked_id": string }; Returns: undefined
                           },
"update_my_login_meta":
{ Args: { "p_ip": string,"p_ua": string }; Returns: Json
                           },
"update_my_privacy":
{ Args: { "p": Json }; Returns: Json
                           },
"update_profile":
{ Args: { "p_avatar": string,"p_bio": string,"p_username": string }; Returns: Json
                           },
"upsert_product_from_link":
{ Args: { "p_product_link_id": string }; Returns: string
                           },
"upsert_push_subscription":
{ Args: { "p_auth": string,"p_device_name"?: string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: string
                           },
"video_visibility_ok":
{ Args: { "p_video": Partial<Omit<Database["public"]['Tables']["Video"]['Row'], Database["public"]['Tables']["Video"]['ComputedFields']>>,"p_viewer_id": string | null }; Returns: boolean
                           },
"videos_by_hashtag":
{ Args: { "p_cursor"?: string,"p_limit"?: number,"p_sort"?: string,"p_tag": string }; Returns: Json
                           },
"touch_notification_delivery_engagement":
{ Args: { "p_event_type": string,"p_notification_id": string,"p_user_id": string }; Returns: boolean
                            },
"reject_legal_policy":
{ Args: { "p_acceptance_method"?: string,"p_document_id": string,"p_request_id"?: string | null,"p_source"?: string,"p_version_id": string }; Returns: Json
                             },
"sync_my_signup_birth_date":
{ Args: Record<PropertyKey, never>; Returns: boolean
                             },
"withdraw_consent":
{ Args: { "p_policy_version_id"?: string | null,"p_purpose": string,"p_request_id"?: string | null }; Returns: Json
                           },
"deny_consent":
{ Args: { "p_policy_version_id"?: string | null,"p_purpose": string,"p_request_id"?: string | null }; Returns: Json
                           },
"current_cookie_policy_version":
{ Args: Record<PropertyKey, never>; Returns: string | null
                           },
"mark_notice_presented":
{ Args: { "p_request_id"?: string | null,"p_version_id": string }; Returns: Json
                           },
"get_my_legal_history":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: Json
                           },
"get_service_legal_requirements":
{ Args: { "p_service": string }; Returns: Json
                           },
"acknowledge_notice":
{ Args: { "p_acceptance_method"?: string,"p_document_id": string,"p_request_id"?: string | null,"p_source"?: string,"p_version_id": string }; Returns: Json
                            },
"_record_strike":
{ Args: { "p_action_key": string,"p_creator_id": string,"p_reason": string,"p_video_id": string | null }; Returns: Json
                            },
"_upload_block_reason":
{ Args: { "p_daily_limit": number,"p_plan_limit": number,"p_user_id": string }; Returns: Json
                            },
"admin_creator_trust":
{ Args: { "p_daily_limit": number,"p_plan_limit": number,"p_user_id": string }; Returns: Json
                            },
"admin_set_creator_trust":
{ Args: { "p_action": string,"p_admin_id": string,"p_days": number | null,"p_ip": string | null,"p_reason": string,"p_request_id": string | null,"p_user_id": string }; Returns: Json
                            },
"creator_auto_publish_eligible":
{ Args: { "p_creator_id": string }; Returns: boolean
                            },
"record_moderation_bulk_verdict":
{ Args: { "p_action_key": string,"p_actor_id": string,"p_decision": string | null,"p_expected": Json,"p_reason": string | null,"p_status": string,"p_video_ids": (string)[] }; Returns: Json
                            },
"record_moderation_verdict":
{ Args: { "p_action_key": string,"p_actor_id": string,"p_decision": string | null,"p_expected_status": string | null,"p_reason": string | null,"p_status": string,"p_video_id": string }; Returns: Json
                            },
"resolve_upload_allowance":
{ Args: { "p_daily_limit": number,"p_plan_limit": number,"p_user_id": string }; Returns: Json
                            },
"try_auto_publish":
{ Args: { "p_video_id": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "recovery_code_entry": {
                        "h": string | null,"usedAt": string | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
