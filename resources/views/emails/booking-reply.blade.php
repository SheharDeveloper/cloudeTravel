<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $reply->subject }}</title>
</head>
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;">
        <tr>
            <td style="background:#26a9e0;padding:20px 28px;color:#ffffff;">
                <div style="font-size:20px;font-weight:bold;">{{ $brand['name'] }}</div>
            </td>
        </tr>
        <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;">
                <p style="margin:0 0 14px;">Dear {{ $customerName ?: 'Customer' }},</p>
                <div>{!! nl2br(e($reply->message)) !!}</div>
            </td>
        </tr>
        <tr>
            <td style="padding:16px 28px;background:#f9fafb;font-size:12px;color:#6b7280;">
                {{ $brand['name'] }}
                @if($brand['phone']) · {{ $brand['phone'] }}@endif
                @if($brand['email']) · {{ $brand['email'] }}@endif
            </td>
        </tr>
    </table>
</body>
</html>
