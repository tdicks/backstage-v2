{{ $greeting }}

@foreach ($lines as $line)
{{ $line }}

@endforeach
@if ($button && $url)
{{ $button }}: {{ $url }}

@endif
{{ $fine }}
