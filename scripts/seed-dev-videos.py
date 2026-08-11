#!/usr/bin/env python3
"""
Seed script for development/test videos
Creates 5+ PUBLISHED videos in Supabase database
Usage: python scripts/seed-dev-videos.py
"""

import os
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from supabase import create_client, Client

def seed_development_videos():
    print('🌱 Seeding development test videos...')
    
    # Initialize Supabase client from environment
    url = os.getenv('SUPABASE_URL')
    key = os.getenv('SUPABASE_SERVICE_ROLE_KEY')
    
    if not url or not key:
        print('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required')
        sys.exit(1)
    
    supabase: Client = create_client(url, key)
    
    # Test video data - distinct, isolated for testing
    test_videos = [
        {
            'title': 'Test Product Demo #1',
            'description': 'This is a test video for development verification',
            'videoUrl': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
            'thumbnailUrl': 'https://images.unsplash.com/photo-1593998066626-70da5e7b1f4c?w=800&q=80',
            'posterUrl': 'https://images.unsplash.com/photo-1593998066626-70da5e7b1f4c?w=800&q=80',
            'duration': 120,
            'contentType': 'video/mp4',
            'viewCount': 100,
            'likeCount': 25,
            'commentCount': 5,
            'saveCount': 10,
            'status': 'PUBLISHED',
            'creatorId': None,
        },
        {
            'title': 'Test Product Demo #2',
            'description': 'Second test video for pagination and loading tests',
            'videoUrl': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
            'thumbnailUrl': 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&q=80',
            'posterUrl': 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&q=80',
            'duration': 180,
            'contentType': 'video/mp4',
            'viewCount': 200,
            'likeCount': 40,
            'commentCount': 8,
            'saveCount': 15,
            'status': 'PUBLISHED',
            'creatorId': None,
        },
        {
            'title': 'Test Product Demo #3',
            'description': 'Third test video for deep link validation',
            'videoUrl': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
            'thumbnailUrl': 'https://images.unsplash.com/photo-1460518451285-271ff84ae3a1?w=800&q=80',
            'posterUrl': 'https://images.unsplash.com/photo-1460518451285-271ff84ae3a1?w=800&q=80',
            'duration': 240,
            'contentType': 'video/mp4',
            'viewCount': 300,
            'likeCount': 55,
            'commentCount': 12,
            'saveCount': 20,
            'status': 'PUBLISHED',
            'creatorId': None,
        },
        {
            'title': 'Test Product Demo #4',
            'description': 'Fourth test video for active player state verification',
            'videoUrl': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
            'thumbnailUrl': 'https://images.unsplash.com/photo-1523717990863-002fb79cf57c?w=800&q=80',
            'posterUrl': 'https://images.unsplash.com/photo-1523717990863-002fb79cf57c?w=800&q=80',
            'duration': 300,
            'contentType': 'video/mp4',
            'viewCount': 400,
            'likeCount': 65,
            'commentCount': 15,
            'saveCount': 25,
            'status': 'PUBLISHED',
            'creatorId': None,
        },
        {
            'title': 'Test Product Demo #5',
            'description': 'Fifth test video for pagination cursor testing',
            'videoUrl': 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
            'thumbnailUrl': 'https://images.unsplash.com/photo-1559136555-93067f7ad2ec?w=800&q=80',
            'posterUrl': 'https://images.unsplash.com/photo-1559136555-93067f7ad2ec?w=800&q=80',
            'duration': 360,
            'contentType': 'video/mp4',
            'viewCount': 500,
            'likeCount': 75,
            'commentCount': 18,
            'saveCount': 30,
            'status': 'PUBLISHED',
            'creatorId': None,
        },
    ]
    
    try:
        # Get all existing videos to avoid duplicates
        existing_response = supabase.table('Video').select('id,title').in_('title', [v['title'] for v in test_videos]).execute()
        existing_videos = existing_response.data
        
        if existing_videos and len(existing_videos) > 0:
            print(f'⚠️  {len(existing_videos)} videos already exist with test titles. Skipping.')
            return
        
        # Insert videos one by one
        inserted_ids = []
        
        for video in test_videos:
            response = supabase.table('Video').insert([video]).select('id').single().execute()
            
            if response.error:
                print(f'❌ Failed to insert video "{video["title"]}": {response.error}')
                continue
            
            inserted_ids.append(response.data.get('id'))
            print(f'✅ Created video: {video["title"]}')
        
        print(f'\n✨ Successfully created {len(inserted_ids)}/{len(test_videos)} test videos')
        print(f'   Video IDs: {", ".join(inserted_ids)}')
        print('\n✅ Ready for testing!')
        
    except Exception as e:
        print(f'❌ Error seeding videos: {str(e)}')
        sys.exit(1)

if __name__ == '__main__':
    seed_development_videos()
