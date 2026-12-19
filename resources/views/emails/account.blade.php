<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Backstage</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Arial,sans-serif;color:#1f1b16;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3dccd;">
        <tr>
            <td style="background:#22395a;color:#e8eef6;font-size:20px;font-weight:700;padding:16px 24px;">Backstage</td>
        </tr>
        <tr>
            <td style="padding:22px 24px 26px;font-size:16px;line-height:1.55;">
                <p style="margin:0 0 14px;">{{ $greeting }}</p>
                @foreach ($lines as $line)
                    <p style="margin:0 0 14px;">{{ $line }}</p>
                @endforeach
                @if ($button && $url)
                    <p style="margin:6px 0 18px;">
                        <a href="{{ $url }}" style="display:inline-block;background:#1f1b16;color:#fffcf6;font-weight:700;text-decoration:none;border-radius:8px;padding:13px 20px;">{{ $button }}</a>
                    </p>
                @endif
                <p style="margin:0;font-size:13px;color:#6f675b;">{{ $fine }}</p>
            </td>
        </tr>
    </table>
</body>
</html>
