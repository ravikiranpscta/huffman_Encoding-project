from django.urls import path
import views

urlpatterns = [
    path('', views.index, name='index'),
    path('style.css', views.serve_css, name='style_css'),
    path('app.js', views.serve_js, name='serve_js'),
    path('api/compress', views.api_compress, name='api_compress'),
    path('api/decompress', views.api_decompress, name='api_decompress'),
    path('api/compress-file', views.api_compress_file, name='api_compress_file'),
    path('api/decompress-file', views.api_decompress_file, name='api_decompress_file'),
]
