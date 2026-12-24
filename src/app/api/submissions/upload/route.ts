import { NextRequest, NextResponse } from 'next/server';
import { MAX_VIDEO_BYTES } from '@/lib/constants';
import { getContainer } from '@/lib/container';
import { getStorageEnv } from '@/lib/env';
import { ApiError, handleApiError } from '@/lib/errors';
import { assertAuthorizedRequest, enforceRateLimit } from '@/lib/security/access-guard';
import { uploadSubmission } from '@/services/submission-upload.service';

export const dynamic = 'force-dynamic';

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    assertAuthorizedRequest(request);
    await enforceRateLimit(request, 'submissions:upload');

    const contentLengthHeader = request.headers.get('content-length')?.trim();
    if (contentLengthHeader) {
      if (!/^\d+$/.test(contentLengthHeader)) {
        throw new ApiError(400, 'invalid_content_length', 'Header Content-Length tidak valid.');
      }
      const contentLength = Number.parseInt(contentLengthHeader, 10);
      if (contentLength > MAX_VIDEO_BYTES + 256 * 1024) {
        throw new ApiError(400, 'file_too_large', 'Ukuran video melebihi batas maksimal 12 MB.');
      }
    }

    const formData = await request.formData();
    const rawFile = formData.get('file');
    if (!(rawFile instanceof File)) {
      throw new ApiError(400, 'missing_file', 'Field file (.mp4) wajib disertakan.');
    }
    if (rawFile.size > MAX_VIDEO_BYTES) {
      throw new ApiError(400, 'file_too_large', 'Ukuran video melebihi batas maksimal 12 MB.');
    }

    const bytes = new Uint8Array(await rawFile.arrayBuffer());
    const rawSource = readFormString(formData, 'sourceEngine');
    const sourceEngine = rawSource === '' ? 'direct_upload' : rawSource;
    const rawParent = readFormString(formData, 'parentSubmissionId');
    const parentSubmissionId =
      rawParent === '' || rawParent.toLowerCase() === 'null' ? null : rawParent;

    const { repos, storage } = getContainer();
    const { bucket } = getStorageEnv();

    const created = await uploadSubmission(
      {
        campaignId: readFormString(formData, 'campaignId'),
        creatorId: readFormString(formData, 'creatorId'),
        caption: readFormString(formData, 'caption'),
        sourceEngine,
        parentSubmissionId,
        bucket,
        file: {
          bytes,
          mimeType: rawFile.type,
          fileName: rawFile.name,
          reportedSize: rawFile.size,
        },
      },
      { repos, storage },
    );

    return NextResponse.json(
      { data: created },
      {
        status: 201,
        headers: {
          Location: `/api/submissions/${created.id}`,
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return handleApiError(error, { route: 'POST /api/submissions/upload' });
  }
}
