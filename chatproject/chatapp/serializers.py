from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Profile, Room, Message


class ProfileSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = Profile
        fields = ['bio', 'avatar', 'is_online', 'last_seen']

    def get_avatar(self, obj):
        request = self.context.get('request')
        if obj.avatar:
            url = obj.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None


class UserSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'avatar', 'bio', 'is_online']

    def _profile(self, obj):
        return getattr(obj, 'profile', None)

    def get_avatar(self, obj):
        p = self._profile(obj)
        if p and p.avatar:
            request = self.context.get('request')
            url = p.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_bio(self, obj):
        p = self._profile(obj)
        return p.bio if p else ''

    def get_is_online(self, obj):
        p = self._profile(obj)
        return p.is_online if p else False


class MessageSerializer(serializers.ModelSerializer):
    sender_id = serializers.IntegerField(source='sender.id', read_only=True)
    sender_name = serializers.CharField(source='sender.username', read_only=True)
    avatar = serializers.SerializerMethodField()
    file = serializers.SerializerMethodField()
    timestamp = serializers.DateTimeField(read_only=True)
    time_str = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            'id', 'sender_id', 'sender_name', 'avatar',
            'content', 'file', 'file_name', 'file_type',
            'timestamp', 'time_str', 'is_read',
        ]

    def get_avatar(self, obj):
        p = getattr(obj.sender, 'profile', None)
        if p and p.avatar:
            request = self.context.get('request')
            url = p.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_file(self, obj):
        if obj.file:
            request = self.context.get('request')
            url = obj.file.url
            return request.build_absolute_uri(url) if request else url
        return None

    def get_time_str(self, obj):
        return obj.timestamp.strftime('%I:%M %p')


class RoomSerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()
    display_avatar = serializers.SerializerMethodField()
    other_user = serializers.SerializerMethodField()
    last_msg = serializers.SerializerMethodField()
    unread = serializers.SerializerMethodField()
    members_count = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = [
            'room',         # nested object with id, name, room_type, description
            'display_name', 'display_avatar',
            'other_user', 'last_msg', 'unread', 'members_count',
        ]

    # Return the Room itself as nested (mirrors Django template rd.room)
    def to_representation(self, instance):
        request = self.context.get('request')
        user = request.user if request else None

        last_msg = instance.messages.last()
        unread = instance.messages.filter(is_read=False).exclude(sender=user).count() if user else 0
        display_name = instance.get_display_name(user) if user else instance.name
        display_avatar_raw = instance.get_display_avatar(user) if user else None
        display_avatar = request.build_absolute_uri(display_avatar_raw) if (request and display_avatar_raw) else display_avatar_raw

        other_user_obj = None
        if instance.room_type == 'direct' and user:
            other = instance.get_other_user(user)
            if other:
                p = getattr(other, 'profile', None)
                av_url = None
                if p and p.avatar:
                    av_url = request.build_absolute_uri(p.avatar.url) if request else p.avatar.url
                other_user_obj = {
                    'id': other.id,
                    'username': other.username,
                    'email': other.email,
                    'bio': p.bio if p else '',
                    'avatar': av_url,
                    'is_online': p.is_online if p else False,
                }

        last_msg_data = None
        if last_msg:
            file_url = None
            if last_msg.file:
                file_url = request.build_absolute_uri(last_msg.file.url) if request else last_msg.file.url
            last_msg_data = {
                'id': last_msg.id,
                'content': last_msg.content,
                'timestamp': last_msg.timestamp.isoformat(),
                'file': file_url,
                'file_name': last_msg.file_name,
                'file_type': last_msg.file_type,
                'sender': last_msg.sender.username,
            }

        return {
            'room': {
                'id': instance.id,
                'name': instance.name,
                'room_type': instance.room_type,
                'description': instance.description,
            },
            'display_name': display_name,
            'display_avatar': display_avatar,
            'other_user': other_user_obj,
            'last_msg': last_msg_data,
            'unread': unread,
            'members_count': instance.members.count(),
        }