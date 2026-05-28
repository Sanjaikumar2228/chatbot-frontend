import json
from django.contrib.auth import login, logout, authenticate
from django.contrib.auth.models import User
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, parser_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
import anthropic
from django.conf import settings

from .models import Room, Message, Profile
from .serializers import RoomSerializer, MessageSerializer, UserSerializer


# ── AUTH ──────────────────────────────────────────────────────────────────────

@api_view(['POST'])
@permission_classes([AllowAny])
def register_view(request):
    username = request.data.get('username', '').strip()
    email = request.data.get('email', '').strip()
    password1 = request.data.get('password1', '')
    password2 = request.data.get('password2', '')
    bio = request.data.get('bio', '').strip()
    avatar = request.FILES.get('avatar')

    errors = {}
    if not username:
        errors['username'] = ['Username is required.']
    elif User.objects.filter(username=username).exists():
        errors['username'] = ['Username already taken.']
    if password1 != password2:
        errors['password2'] = ['Passwords do not match.']
    if len(password1) < 6:
        errors['password1'] = ['Password must be at least 6 characters.']
    if errors:
        return Response(errors, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(username=username, email=email, password=password1)
    profile, _ = Profile.objects.get_or_create(user=user)
    profile.bio = bio
    if avatar:
        profile.avatar = avatar
    profile.is_online = True
    profile.save()

    token, _ = Token.objects.get_or_create(user=user)
    return Response({
        'token': token.key,
        'user': _user_data(user, request),
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    username = request.data.get('username', '')
    password = request.data.get('password', '')
    user = authenticate(username=username, password=password)
    if not user:
        return Response({'detail': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)
    Profile.objects.get_or_create(user=user)
    Profile.objects.filter(user=user).update(is_online=True)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({'token': token.key, 'user': _user_data(user, request)})


@api_view(['POST'])
def logout_view(request):
    Profile.objects.filter(user=request.user).update(is_online=False, last_seen=timezone.now())
    Token.objects.filter(user=request.user).delete()
    return Response({'detail': 'Logged out.'})


def _user_data(user, request=None):
    profile = getattr(user, 'profile', None)
    avatar = None
    if profile and profile.avatar:
        url = profile.avatar.url
        avatar = request.build_absolute_uri(url) if request else url
    return {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'bio': profile.bio if profile else '',
        'avatar': avatar,
        'is_online': profile.is_online if profile else False,
    }


# ── PROFILE ───────────────────────────────────────────────────────────────────

@api_view(['GET', 'PUT'])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def profile_view(request, username=None):
    if username:
        target = get_object_or_404(User, username=username)
    else:
        target = request.user
    Profile.objects.get_or_create(user=target)

    if request.method == 'GET':
        return Response(_user_data(target, request))

    if request.method == 'PUT' and target == request.user:
        user = request.user
        user.first_name = request.data.get('first_name', user.first_name)
        user.last_name = request.data.get('last_name', user.last_name)
        user.email = request.data.get('email', user.email)
        user.save()
        profile = user.profile
        profile.bio = request.data.get('bio', profile.bio)
        if 'avatar' in request.FILES:
            profile.avatar = request.FILES['avatar']
        profile.save()
        return Response(_user_data(user, request))

    return Response({'detail': 'Not allowed.'}, status=403)


# ── USERS ─────────────────────────────────────────────────────────────────────

@api_view(['GET'])
def users_list(request):
    users = User.objects.exclude(id=request.user.id).select_related('profile')
    data = [_user_data(u, request) for u in users]
    return Response(data)


@api_view(['GET'])
def user_status_api(request):
    user_ids = request.GET.get('ids', '').split(',')
    profiles = Profile.objects.filter(user_id__in=user_ids).values('user_id', 'is_online')
    return Response({str(p['user_id']): {'is_online': p['is_online']} for p in profiles})


# ── ROOMS ─────────────────────────────────────────────────────────────────────

@api_view(['GET'])
def rooms_list(request):
    rooms = request.user.rooms.all().prefetch_related('members', 'members__profile')
    data = [RoomSerializer(r, context={'request': request}).data for r in rooms]
    return Response(data)


@api_view(['POST'])
def start_direct_chat(request, user_id):
    other = get_object_or_404(User, id=user_id)
    existing = Room.objects.filter(room_type='direct', members=request.user).filter(members=other)
    if existing.exists():
        room = existing.first()
    else:
        room = Room.objects.create(room_type='direct', name=f'{request.user.username}-{other.username}')
        room.members.add(request.user, other)
    return Response({'room_id': room.id})


@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
def create_group(request):
    name = request.data.get('name', '').strip()
    if not name:
        return Response({'name': ['Group name is required.']}, status=400)
    room = Room.objects.create(
        name=name,
        description=request.data.get('description', ''),
        room_type='group',
        admin=request.user,
    )
    if 'avatar' in request.FILES:
        room.avatar = request.FILES['avatar']
        room.save()
    room.members.add(request.user)
    member_ids = request.data.getlist('members')
    for mid in member_ids:
        try:
            room.members.add(User.objects.get(id=int(mid)))
        except (User.DoesNotExist, ValueError):
            pass
    return Response({'room_id': room.id}, status=status.HTTP_201_CREATED)


# ── MESSAGES ──────────────────────────────────────────────────────────────────

@api_view(['GET'])
def messages_list(request, room_id):
    room = get_object_or_404(Room, id=room_id)
    if request.user not in room.members.all():
        return Response({'detail': 'Not a member.'}, status=403)
    msgs = room.messages.select_related('sender', 'sender__profile').order_by('timestamp')
    # Mark unread
    room.messages.filter(is_read=False).exclude(sender=request.user).update(is_read=True)
    data = MessageSerializer(msgs, many=True, context={'request': request}).data
    return Response(data)


@api_view(['GET'])
def room_members(request, room_id):
    room = get_object_or_404(Room, id=room_id)
    if request.user not in room.members.all():
        return Response({'detail': 'Not a member.'}, status=403)
    members = room.members.select_related('profile').all()
    result = []
    for m in members:
        p = getattr(m, 'profile', None)
        av = None
        if p and p.avatar:
            av = request.build_absolute_uri(p.avatar.url)
        result.append({
            'id': m.id,
            'username': m.username,
            'bio': p.bio if p else '',
            'avatar': av,
            'is_online': p.is_online if p else False,
            'is_admin': room.admin_id == m.id,
        })
    return Response(result)


@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
def upload_file(request, room_id):
    room = get_object_or_404(Room, id=room_id)
    if request.user not in room.members.all():
        return Response({'error': 'Not a member'}, status=403)
    f = request.FILES.get('file')
    if not f:
        return Response({'error': 'No file'}, status=400)
    msg = Message.objects.create(
        room=room, sender=request.user,
        content=request.data.get('caption', ''),
        file=f, file_name=f.name, file_type=f.content_type,
    )
    profile = getattr(request.user, 'profile', None)
    av = None
    if profile and profile.avatar:
        av = request.build_absolute_uri(profile.avatar.url)
    return Response({
        'message_id': msg.id,
        'sender_id': request.user.id,
        'sender_name': request.user.username,
        'avatar': av,
        'timestamp': msg.timestamp.strftime('%I:%M %p'),
        'file': request.build_absolute_uri(msg.file.url),
        'file_name': msg.file_name,
        'file_type': msg.file_type,
        'content': msg.content,
    })


# ── CLAUDE AI ─────────────────────────────────────────────────────────────────

@api_view(['POST'])
@permission_classes([AllowAny])
def claude_chat(request):
    user_message = request.data.get('message', '').strip()
    if not user_message:
        return Response({'error': 'Message is required.'}, status=400)
    try:
        client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
        message = client.messages.create(
            model='claude-sonnet-4-5',
            max_tokens=1024,
            messages=[{'role': 'user', 'content': user_message}],
        )
        return Response({'response': message.content[0].text})
    except Exception as e:
        return Response({'error': str(e)}, status=500)
    

@api_view(['POST'])
def send_message(request, room_id):
    room = get_object_or_404(Room, id=room_id)
    if request.user not in room.members.all():
        return Response({'error': 'Not allowed'}, status=403)
    content = request.data.get('content', '').strip()
    if not content:
        return Response({'error': 'Empty message'}, status=400)
    msg = Message.objects.create(room=room, sender=request.user, content=content)
    return Response({
        'id': msg.id,
        'content': msg.content,
        'time': msg.timestamp.strftime('%I:%M %p'),
    })