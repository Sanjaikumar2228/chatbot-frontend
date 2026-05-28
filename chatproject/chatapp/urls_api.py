from django.urls import path
from . import views_api

urlpatterns = [
    # Auth
    path('auth/register/',        views_api.register_view,    name='api-register'),
    path('auth/login/',           views_api.login_view,       name='api-login'),
    path('auth/logout/',          views_api.logout_view,      name='api-logout'),

    # Profile
    path('profile/',              views_api.profile_view,     name='api-profile'),
    path('profile/<str:username>/', views_api.profile_view,   name='api-user-profile'),

    # Users
    path('users/',                views_api.users_list,       name='api-users'),
    path('status/',               views_api.user_status_api,  name='api-status'),

    # Rooms
    path('rooms/',                views_api.rooms_list,       name='api-rooms'),
    path('rooms/group/',          views_api.create_group,     name='api-create-group'),
    path('rooms/direct/<int:user_id>/', views_api.start_direct_chat, name='api-start-direct'),
    path('rooms/<int:room_id>/messages/', views_api.messages_list,   name='api-messages'),
    path('rooms/<int:room_id>/members/',  views_api.room_members,    name='api-members'),
    path('rooms/<int:room_id>/upload/',   views_api.upload_file,     name='api-upload'),

    # Claude AI
    path('claude/',               views_api.claude_chat,      name='api-claude'),

    path('rooms/<int:room_id>/send/', views_api.send_message, name='api-send'),

]