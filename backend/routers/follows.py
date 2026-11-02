from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from uuid import UUID

from db.deps import get_db
from models.follows import UserFollowsUser, UserFollowsGame
from models.user import User
from models.game import Game
from schemas.follows import FollowResponse, FollowUserResponse, FollowersCountResponse, GameFollowResponse
from services.notifications import notify_follow

router = APIRouter(prefix="/follows", tags=["follows"])


@router.post("/users/{user_id}", response_model=FollowResponse)
def follow_user(
    user_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Follow a user.

    Args:
        user_id: The ID of the user to follow
        current_user_id: The ID of the current user (follower)

    Returns:
        FollowResponse with the follow relationship details
    """
    # Check if trying to follow self
    if user_id == current_user_id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself")

    # Check if user to follow exists
    user_to_follow = db.query(User).filter(User.user_id == user_id).first()
    if not user_to_follow:
        raise HTTPException(status_code=404, detail="User not found")

    # Check if current user exists
    current_user = db.query(User).filter(User.user_id == current_user_id).first()
    if not current_user:
        raise HTTPException(status_code=404, detail="Current user not found")

    # Check if already following
    existing_follow = db.query(UserFollowsUser).filter(
        UserFollowsUser.follower_id == current_user_id,
        UserFollowsUser.followed_id == user_id
    ).first()

    if existing_follow:
        # Return existing relationship instead of error
        return existing_follow

    # Create follow relationship
    follow = UserFollowsUser(
        follower_id=current_user_id,
        followed_id=user_id
    )
    db.add(follow)
    notify_follow(db, current_user, user_id)
    db.commit()
    db.refresh(follow)

    return follow


@router.delete("/users/{user_id}")
def unfollow_user(
    user_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Unfollow a user.

    Args:
        user_id: The ID of the user to unfollow
        current_user_id: The ID of the current user (follower)

    Returns:
        Success message
    """
    # Find the follow relationship
    follow = db.query(UserFollowsUser).filter(
        UserFollowsUser.follower_id == current_user_id,
        UserFollowsUser.followed_id == user_id
    ).first()

    if not follow:
        # Return success even if relationship doesn't exist (idempotent)
        return {"message": "User unfollowed successfully"}

    db.delete(follow)
    db.commit()

    return {"message": "User unfollowed successfully"}


@router.get("/users/following", response_model=list[FollowUserResponse])
def get_following(
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Get list of users the current user follows.

    Args:
        current_user_id: The ID of the current user

    Returns:
        List of users the current user follows
    """
    # Check if current user exists
    current_user = db.query(User).filter(User.user_id == current_user_id).first()
    if not current_user:
        raise HTTPException(status_code=404, detail="Current user not found")

    # Get all users that current user follows
    following = db.query(User).join(
        UserFollowsUser,
        UserFollowsUser.followed_id == User.user_id
    ).filter(
        UserFollowsUser.follower_id == current_user_id
    ).all()

    return following


@router.get("/users/followers", response_model=list[FollowUserResponse])
def get_followers(
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Get list of users who follow the current user.

    Args:
        current_user_id: The ID of the current user

    Returns:
        List of users who follow the current user
    """
    # Check if current user exists
    current_user = db.query(User).filter(User.user_id == current_user_id).first()
    if not current_user:
        raise HTTPException(status_code=404, detail="Current user not found")

    # Get all users who follow current user
    followers = db.query(User).join(
        UserFollowsUser,
        UserFollowsUser.follower_id == User.user_id
    ).filter(
        UserFollowsUser.followed_id == current_user_id
    ).all()

    return followers


@router.get("/users/{user_id}/status")
def get_follow_status(
    user_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Check if current user follows a specific user.

    Args:
        user_id: The ID of the user to check
        current_user_id: The ID of the current user

    Returns:
        Dict with is_following boolean
    """
    follow = db.query(UserFollowsUser).filter(
        UserFollowsUser.follower_id == current_user_id,
        UserFollowsUser.followed_id == user_id
    ).first()

    return {"is_following": follow is not None}


@router.get("/users/{user_id}/count", response_model=FollowersCountResponse)
def get_followers_count(
    user_id: UUID,
    db: Session = Depends(get_db)
):
    """
    Get follower and following counts for a user.

    Args:
        user_id: The ID of the user

    Returns:
        Dict with followers_count and following_count
    """
    # Check if user exists
    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    followers_count = db.query(UserFollowsUser).filter(
        UserFollowsUser.followed_id == user_id
    ).count()

    following_count = db.query(UserFollowsUser).filter(
        UserFollowsUser.follower_id == user_id
    ).count()

    return {
        "followers_count": followers_count,
        "following_count": following_count
    }


@router.get("/games/{game_id}/friends-playing")
def get_friends_playing_game(
    game_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """
    Get list of friends (users the current user follows) who are following/playing a specific game.

    Args:
        game_id: The ID of the game
        current_user_id: The ID of the current user

    Returns:
        Dict with friends_playing list and count
    """
    # Check if game exists
    game = db.query(Game).filter(Game.game_id == game_id).first()
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    # Check if current user exists
    current_user = db.query(User).filter(User.user_id == current_user_id).first()
    if not current_user:
        raise HTTPException(status_code=404, detail="Current user not found")

    # Get all users the current user follows
    following_ids = db.query(UserFollowsUser.followed_id).filter(
        UserFollowsUser.follower_id == current_user_id
    ).all()
    following_ids = [fid[0] for fid in following_ids]

    if not following_ids:
        return {"friends_playing": [], "count": 0}

    # Get users from the following list who are also following this game
    friends_playing = db.query(User).join(
        UserFollowsGame,
        UserFollowsGame.user_id == User.user_id
    ).filter(
        UserFollowsGame.game_id == game_id,
        User.user_id.in_(following_ids)
    ).all()

    return {
        "friends_playing": [
            {
                "user_id": str(user.user_id),
                "username": user.username,
                "email": user.email
            }
            for user in friends_playing
        ],
        "count": len(friends_playing)
    }


@router.get("/games/friends-playing/batch")
def get_friends_playing_batch(
    game_ids: list[UUID] = Query(..., description="List of game IDs to check"),
    current_user_id: UUID = Query(..., description="Current user ID"),
    db: Session = Depends(get_db)
):
    """
    Get friends playing data for multiple games at once.
    Returns a map of game_id -> { friends_playing: [...], count: int }

    Args:
        game_ids: List of game IDs to check
        current_user_id: The ID of the current user

    Returns:
        Dict mapping game_id to friends playing data
    """
    # Check if current user exists
    current_user = db.query(User).filter(User.user_id == current_user_id).first()
    if not current_user:
        raise HTTPException(status_code=404, detail="Current user not found")

    # Get all users the current user follows
    following_ids = db.query(UserFollowsUser.followed_id).filter(
        UserFollowsUser.follower_id == current_user_id
    ).all()
    following_ids = [fid[0] for fid in following_ids]

    if not following_ids or not game_ids:
        # Return empty result for each game
        return {str(gid): {"friends_playing": [], "count": 0} for gid in game_ids}

    # Get all UserFollowsGame records for the games and following users
    follows_records = db.query(UserFollowsGame, User).join(
        User,
        UserFollowsGame.user_id == User.user_id
    ).filter(
        UserFollowsGame.game_id.in_(game_ids),
        UserFollowsGame.user_id.in_(following_ids)
    ).all()

    # Group by game_id
    result = {}
    for game_id in game_ids:
        game_id_str = str(game_id)
        friends_for_game = [
            {
                "user_id": str(user.user_id),
                "username": user.username,
                "email": user.email
            }
            for follow, user in follows_records
            if follow.game_id == game_id
        ]
        result[game_id_str] = {
            "friends_playing": friends_for_game,
            "count": len(friends_for_game)
        }

    # Fill in games with no friends playing
    for game_id in game_ids:
        game_id_str = str(game_id)
        if game_id_str not in result:
            result[game_id_str] = {"friends_playing": [], "count": 0}

    return result


@router.post("/games/{game_id}", response_model=GameFollowResponse)
def follow_game(
    game_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """Follow a game. Idempotent: following twice returns the existing row."""
    if db.query(Game).filter(Game.game_id == game_id).first() is None:
        raise HTTPException(status_code=404, detail="Game not found")
    if db.query(User).filter(User.user_id == current_user_id).first() is None:
        raise HTTPException(status_code=404, detail="Current user not found")

    existing = db.query(UserFollowsGame).filter(
        UserFollowsGame.user_id == current_user_id,
        UserFollowsGame.game_id == game_id
    ).first()
    if existing:
        return existing

    follow = UserFollowsGame(user_id=current_user_id, game_id=game_id)
    db.add(follow)
    db.commit()
    db.refresh(follow)
    return follow


@router.delete("/games/{game_id}")
def unfollow_game(
    game_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """Unfollow a game. Idempotent."""
    follow = db.query(UserFollowsGame).filter(
        UserFollowsGame.user_id == current_user_id,
        UserFollowsGame.game_id == game_id
    ).first()
    if follow:
        db.delete(follow)
        db.commit()
    return {"message": "Game unfollowed successfully"}


@router.get("/games/{game_id}/status")
def get_game_follow_status(
    game_id: UUID,
    current_user_id: UUID,  # In production, this would come from auth token
    db: Session = Depends(get_db)
):
    """Check if the current user follows a game."""
    follow = db.query(UserFollowsGame).filter(
        UserFollowsGame.user_id == current_user_id,
        UserFollowsGame.game_id == game_id
    ).first()
    return {"is_following": follow is not None}
