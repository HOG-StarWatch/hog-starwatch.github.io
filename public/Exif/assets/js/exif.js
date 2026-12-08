/*
 * Jimpl static replica — client side EXIF / metadata reader.
 * Works on JPEG, TIFF, PNG, WebP and GIF entirely in the browser.
 * Exposes window.JimplExif (or module.exports in Node for the build script).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.JimplExif = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

  var IFD0_TAGS = {
    0x0100: 'ImageWidth',
    0x0101: 'ImageHeight',
    0x0102: 'BitsPerSample',
    0x0103: 'Compression',
    0x0106: 'PhotometricInterpretation',
    0x010e: 'ImageDescription',
    0x010f: 'Make',
    0x0110: 'Model',
    0x0112: 'Orientation',
    0x011a: 'XResolution',
    0x011b: 'YResolution',
    0x0128: 'ResolutionUnit',
    0x0131: 'Software',
    0x0132: 'ModifyDate',
    0x013b: 'Artist',
    0x013e: 'WhitePoint',
    0x013f: 'PrimaryChromaticities',
    0x0201: 'ThumbnailOffset',
    0x0202: 'ThumbnailLength',
    0x0211: 'YCbCrCoefficients',
    0x0212: 'YCbCrSubSampling',
    0x0213: 'YCbCrPositioning',
    0x0214: 'ReferenceBlackWhite',
    0x8298: 'Copyright',
    0x8769: 'ExifOffset',
    0x8825: 'GPSInfo',
    0x9c9b: 'XPTitle',
    0x9c9c: 'XPComment',
    0x9c9d: 'XPAuthor',
    0x9c9e: 'XPKeywords',
    0x9c9f: 'XPSubject'
  };

  var EXIF_TAGS = {
    0x829a: 'ExposureTime',
    0x829d: 'FNumber',
    0x8822: 'ExposureProgram',
    0x8827: 'ISO',
    0x8830: 'SensitivityType',
    0x8831: 'StandardOutputSensitivity',
    0x8832: 'RecommendedExposureIndex',
    0x8833: 'ISOSpeed',
    0x9000: 'ExifVersion',
    0x9003: 'DateTimeOriginal',
    0x9004: 'CreateDate',
    0x9010: 'OffsetTime',
    0x9011: 'OffsetTimeOriginal',
    0x9012: 'OffsetTimeDigitized',
    0x9101: 'ComponentsConfiguration',
    0x9102: 'CompressedBitsPerPixel',
    0x9201: 'ShutterSpeedValue',
    0x9202: 'ApertureValue',
    0x9203: 'BrightnessValue',
    0x9204: 'ExposureCompensation',
    0x9205: 'MaxApertureValue',
    0x9206: 'SubjectDistance',
    0x9207: 'MeteringMode',
    0x9208: 'LightSource',
    0x9209: 'Flash',
    0x920a: 'FocalLength',
    0x9214: 'SubjectArea',
    0x927c: 'MakerNote',
    0x9286: 'UserComment',
    0x9290: 'SubSecTime',
    0x9291: 'SubSecTimeOriginal',
    0x9292: 'SubSecTimeDigitized',
    0x9400: 'AmbientTemperature',
    0x9401: 'Humidity',
    0x9402: 'Pressure',
    0x9403: 'WaterDepth',
    0x9404: 'Acceleration',
    0x9405: 'CameraElevationAngle',
    0xa000: 'FlashpixVersion',
    0xa001: 'ColorSpace',
    0xa002: 'ExifImageWidth',
    0xa003: 'ExifImageHeight',
    0xa004: 'RelatedSoundFile',
    0xa20b: 'FlashEnergy',
    0xa20e: 'FocalPlaneXResolution',
    0xa20f: 'FocalPlaneYResolution',
    0xa210: 'FocalPlaneResolutionUnit',
    0xa214: 'SubjectLocation',
    0xa215: 'ExposureIndex',
    0xa217: 'SensingMethod',
    0xa300: 'FileSource',
    0xa301: 'SceneType',
    0xa302: 'CFAPattern',
    0xa401: 'CustomRendered',
    0xa402: 'ExposureMode',
    0xa403: 'WhiteBalance',
    0xa404: 'DigitalZoomRatio',
    0xa405: 'FocalLengthIn35mmFormat',
    0xa406: 'SceneCaptureType',
    0xa407: 'GainControl',
    0xa408: 'Contrast',
    0xa409: 'Saturation',
    0xa40a: 'Sharpness',
    0xa40c: 'SubjectDistanceRange',
    0xa420: 'ImageUniqueID',
    0xa430: 'OwnerName',
    0xa431: 'SerialNumber',
    0xa432: 'LensInfo',
    0xa433: 'LensMake',
    0xa434: 'LensModel',
    0xa435: 'LensSerialNumber',
    0xa460: 'CompositeImage',
    0xa461: 'CompositeImageCount',
    0xa462: 'CompositeImageExposureTimes'
  };

  var GPS_TAGS = {
    0x0000: 'GPSVersionID',
    0x0001: 'GPSLatitudeRef',
    0x0002: 'GPSLatitude',
    0x0003: 'GPSLongitudeRef',
    0x0004: 'GPSLongitude',
    0x0005: 'GPSAltitudeRef',
    0x0006: 'GPSAltitude',
    0x0007: 'GPSTimeStamp',
    0x0008: 'GPSSatellites',
    0x0009: 'GPSStatus',
    0x000a: 'GPSMeasureMode',
    0x000b: 'GPSDOP',
    0x000c: 'GPSSpeedRef',
    0x000d: 'GPSSpeed',
    0x000e: 'GPSTrackRef',
    0x000f: 'GPSTrack',
    0x0010: 'GPSImgDirectionRef',
    0x0011: 'GPSImgDirection',
    0x0012: 'GPSMapDatum',
    0x001d: 'GPSDateStamp',
    0x001f: 'GPSHPositioningError'
  };

  function isBytes(v) {
    return v instanceof Uint8Array;
  }

  function trimNulls(str) {
    return String(str).replace(/\0+$/, '').replace(/^\u0000+/, '').trim();
  }

  function asciiOf(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function bytesToHex(bytes, max) {
    var n = Math.min(bytes.length, max || 32);
    var out = [];
    for (var i = 0; i < n; i++) out.push(('0' + bytes[i].toString(16)).slice(-2));
    return out.join(' ');
  }

  function decodeText(bytes) {
    // UTF-8 first, fall back to latin-1
    try {
      if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      }
    } catch (e) {}
    return asciiOf(bytes);
  }

  function num(v) {
    if (Array.isArray(v) && v.length && Array.isArray(v[0])) return v[0][1] ? v[0][0] / v[0][1] : 0;
    if (Array.isArray(v)) return typeof v[0] === 'number' ? v[0] : 0;
    return typeof v === 'number' ? v : 0;
  }

  function rational(v) {
    if (Array.isArray(v) && Array.isArray(v[0])) return v[0][1] ? v[0][0] / v[0][1] : 0;
    return num(v);
  }

  function dec(v, digits) {
    var n = Math.round(v * Math.pow(10, digits === undefined ? 1 : digits)) / Math.pow(10, digits === undefined ? 1 : digits);
    return String(n);
  }

  function formatShutter(v) {
    if (!v || !isFinite(v)) return '0';
    if (v >= 1) return dec(v, 2);
    var den = Math.round(1 / v);
    return '1/' + den;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  var ORIENTATIONS = {
    1: 'Horizontal (normal)',
    2: 'Mirror horizontal',
    3: 'Rotate 180',
    4: 'Mirror vertical',
    5: 'Mirror horizontal and rotate 270 CW',
    6: 'Rotate 90 CW',
    7: 'Mirror horizontal and rotate 90 CW',
    8: 'Rotate 270 CW'
  };

  var EXPOSURE_PROGRAMS = {
    0: 'Not Defined',
    1: 'Manual',
    2: 'Program AE',
    3: 'Aperture-priority AE',
    4: 'Shutter speed priority AE',
    5: 'Creative (Slow speed)',
    6: 'Action (High speed)',
    7: 'Portrait',
    8: 'Landscape',
    9: 'Bulb'
  };

  var METERING_MODES = {
    0: 'Unknown',
    1: 'Average',
    2: 'Center-weighted average',
    3: 'Spot',
    4: 'Multi-spot',
    5: 'Multi-segment',
    6: 'Partial',
    255: 'Other'
  };

  var LIGHT_SOURCES = {
    0: 'Unknown',
    1: 'Daylight',
    2: 'Fluorescent',
    3: 'Tungsten (Incandescent)',
    4: 'Flash',
    9: 'Fine Weather',
    10: 'Cloudy',
    11: 'Shade',
    12: 'Daylight Fluorescent',
    13: 'Day White Fluorescent',
    14: 'Cool White Fluorescent',
    15: 'White Fluorescent',
    16: 'Warm White Fluorescent',
    17: 'Standard Light A',
    18: 'Standard Light B',
    19: 'Standard Light C',
    20: 'D55',
    21: 'D65',
    22: 'D75',
    23: 'D50',
    24: 'ISO Studio Tungsten',
    255: 'Other'
  };

  var COMPRESSION = {
    1: 'Uncompressed',
    2: 'CCITT 1D',
    3: 'T4/Group 3 Fax',
    4: 'T6/Group 4 Fax',
    5: 'LZW',
    6: 'JPEG (old-style)',
    7: 'JPEG',
    8: 'Adobe Deflate',
    32773: 'PackBits'
  };

  var PHOTOMETRIC = {
    0: 'WhiteIsZero',
    1: 'BlackIsZero',
    2: 'RGB',
    3: 'Palette',
    4: 'Transparency Mask',
    5: 'CMYK',
    6: 'YCbCr',
    8: 'CIELab',
    9: 'ICCLab'
  };

  function formatFlash(v) {
    var fired = v & 1;
    var returnLight = (v >> 1) & 3;
    var mode = (v >> 3) & 3;
    var noFlash = (v >> 5) & 1;
    var redEye = (v >> 6) & 1;
    var parts = [];
    if (noFlash) return 'No Flash';
    parts.push(fired ? 'Fired' : 'Off, Did not fire');
    if (redEye && fired) parts.push('Red-eye reduction');
    if (fired && returnLight === 2) parts.push('Return not detected');
    if (fired && returnLight === 3) parts.push('Return detected');
    if (mode === 1) parts.push('Compulsory flash mode');
    if (mode === 2) parts.push('Suppressed flash mode');
    if (mode === 3) parts.push('Auto mode');
    return parts.join(', ');
  }

  function dms(value, ref) {
    if (!Array.isArray(value) || value.length < 3) return '';
    var d = rational([value[0]]);
    var m = rational([value[1]]);
    var s = rational([value[2]]);
    var out = Math.floor(d) + ' deg ' + Math.floor(m) + "' " + (Math.round(s * 100) / 100) + '"';
    if (ref) out += ' ' + ref;
    return out;
  }

  function decimalFromDms(value) {
    if (!Array.isArray(value) || value.length < 3) return NaN;
    return rational([value[0]]) + rational([value[1]]) / 60 + rational([value[2]]) / 3600;
  }

  /* ---------------------------------------------------------------- *
   * TIFF / EXIF
   * ---------------------------------------------------------------- */

  function parseTiff(bytes, tiffStart, target) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (tiffStart + 8 > bytes.length) return false;
    var bo = dv.getUint16(tiffStart);
    if (bo !== 0x4949 && bo !== 0x4d4d) return false;
    var le = bo === 0x4949;
    var u16 = function (o) { return dv.getUint16(o, le); };
    var u32 = function (o) { return dv.getUint32(o, le); };

    function readValue(type, count, offset) {
      var size = TYPE_SIZE[type] * count;
      if (offset < 0 || offset + size > bytes.length) return null;
      var out, i;
      switch (type) {
        case 1: case 7: // BYTE / UNDEFINED
          return bytes.subarray(offset, offset + count);
        case 6: // SBYTE
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getInt8(offset + i));
          return out;
        case 2: // ASCII
          return trimNulls(decodeText(bytes.subarray(offset, offset + count)));
        case 3: // SHORT
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getUint16(offset + i * 2, le));
          return count === 1 ? out[0] : out;
        case 8: // SSHORT
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getInt16(offset + i * 2, le));
          return count === 1 ? out[0] : out;
        case 4: // LONG
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getUint32(offset + i * 4, le));
          return count === 1 ? out[0] : out;
        case 9: // SLONG
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getInt32(offset + i * 4, le));
          return count === 1 ? out[0] : out;
        case 5: // RATIONAL
          out = [];
          for (i = 0; i < count; i++) {
            out.push([dv.getUint32(offset + i * 8, le), dv.getUint32(offset + i * 8 + 4, le)]);
          }
          return out;
        case 10: // SRATIONAL
          out = [];
          for (i = 0; i < count; i++) {
            out.push([dv.getInt32(offset + i * 8, le), dv.getInt32(offset + i * 8 + 4, le)]);
          }
          return out;
        case 11: // FLOAT
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getFloat32(offset + i * 4, le));
          return count === 1 ? out[0] : out;
        case 12: // DOUBLE
          out = [];
          for (i = 0; i < count; i++) out.push(dv.getFloat64(offset + i * 8, le));
          return count === 1 ? out[0] : out;
        default:
          return bytes.subarray(offset, offset + Math.min(size, 64));
      }
    }

    var seen = {};

    function readIFD(offset, group) {
      if (!offset || offset < tiffStart || offset + 2 > bytes.length) return 0;
      if (seen[group]) return 0;
      seen[group] = true;
      var n = u16(offset);
      if (n > 1000) return 0;
      var p = offset + 2;
      for (var i = 0; i < n; i++, p += 12) {
        if (p + 12 > bytes.length) break;
        var tag = u16(p);
        var type = u16(p + 2);
        var count = u32(p + 4);
        var size = (TYPE_SIZE[type] || 1) * count;
        if (count > 100000) continue;
        var valueOffset = p + 8;
        if (size > 4) {
          var rel = u32(p + 8);
          valueOffset = tiffStart + rel;
          if (valueOffset + size > bytes.length) continue;
        }

        if (group === 'ifd0' && tag === 0x8769) {
          readIFD(tiffStart + u32(p + 8), 'exif');
          continue;
        }
        if (group === 'ifd0' && tag === 0x8825) {
          readIFD(tiffStart + u32(p + 8), 'gps');
          continue;
        }
        if (tag === 0x927c) {
          target.groups.exif.push({ name: 'MakerNote', value: 'Binary data ' + size + ' bytes', binary: true });
          continue;
        }

        var raw = readValue(type, count, valueOffset);
        if (raw === null || raw === undefined) continue;
        var map = group === 'ifd0' ? IFD0_TAGS : group === 'exif' ? EXIF_TAGS : GPS_TAGS;
        var name = map[tag];
        if (!name) continue;
        var formatted = formatTag(name, type, count, raw);
        if (formatted === null) continue;
        target.groups[group].push({ name: name, value: formatted, raw: raw, type: type, count: count });

        if (name === 'GPSLatitudeRef') target.gps.latRef = String(raw).trim();
        if (name === 'GPSLongitudeRef') target.gps.lonRef = String(raw).trim();
        if (name === 'GPSAltitudeRef') target.gps.altRef = num(raw);
      }
      // next IFD (thumbnail)
      var next = u32(offset + 2 + n * 12);
      if (group === 'ifd0' && next && !seen.ifd1) readIFD(tiffStart + next, 'ifd1');
      return next;
    }

    var ok = false;
    try {
      readIFD(tiffStart + u32(tiffStart + 4), 'ifd0');
      ok = true;
    } catch (e) {
      ok = target.groups.ifd0.length + target.groups.exif.length > 0;
    }
    return ok;
  }

  function formatTag(name, type, count, raw) {
    var v;
    switch (name) {
      case 'ImageWidth':
      case 'ImageHeight':
      case 'ExifImageWidth':
      case 'ExifImageHeight':
      case 'ThumbnailOffset':
      case 'ThumbnailLength':
      case 'Orientation':
      case 'ResolutionUnit':
      case 'BitsPerSample':
        if (name === 'Orientation') return ORIENTATIONS[raw] || String(raw);
        if (name === 'ResolutionUnit') return raw === 2 ? 'inches' : raw === 3 ? 'cm' : String(raw);
        return String(raw);
      case 'Compression':
        return COMPRESSION[raw] || String(raw);
      case 'PhotometricInterpretation':
        return PHOTOMETRIC[raw] || String(raw);
      case 'YCbCrPositioning':
        return raw === 1 ? 'Centered' : raw === 2 ? 'Co-sited' : String(raw);
      case 'XResolution':
      case 'YResolution':
        return dec(rational(raw), 4);
      case 'WhitePoint':
      case 'PrimaryChromaticities':
      case 'YCbCrCoefficients':
      case 'ReferenceBlackWhite':
        return Array.isArray(raw) ? raw.map(function (r) { return dec(rational([r]), 5); }).join(' ') : String(raw);
      case 'ExposureTime':
        return formatShutter(rational(raw));
      case 'ShutterSpeedValue':
        v = rational(raw);
        return v > 0 ? '1/' + Math.round(Math.pow(2, v)) : formatShutter(v);
      case 'FNumber':
        return dec(rational(raw), 1);
      case 'ApertureValue':
      case 'MaxApertureValue':
        v = rational(raw);
        return dec(Math.pow(Math.SQRT2, v), 1);
      case 'BrightnessValue':
        return dec(rational(raw), 4);
      case 'ExposureCompensation':
        v = rational(raw);
        return (v > 0 ? '+' : '') + dec(v, 2);
      case 'FocalLength':
        return dec(rational(raw), 1) + ' mm';
      case 'FocalLengthIn35mmFormat':
        return String(raw) + ' mm';
      case 'LensInfo':
        return Array.isArray(raw) ? raw.map(function (r) { return dec(rational([r]), 1); }).join(' ') : String(raw);
      case 'Flash':
        return formatFlash(num(raw));
      case 'ExposureProgram':
        return EXPOSURE_PROGRAMS[num(raw)] || String(raw);
      case 'MeteringMode':
        return METERING_MODES[num(raw)] || String(raw);
      case 'LightSource':
        return LIGHT_SOURCES[num(raw)] || String(raw);
      case 'ExposureMode':
        return num(raw) === 0 ? 'Auto' : num(raw) === 1 ? 'Manual' : num(raw) === 2 ? 'Auto bracket' : String(raw);
      case 'WhiteBalance':
        return num(raw) === 0 ? 'Auto' : num(raw) === 1 ? 'Manual' : String(raw);
      case 'ColorSpace':
        return num(raw) === 1 ? 'sRGB' : num(raw) === 65535 ? 'Uncalibrated' : String(raw);
      case 'SceneCaptureType':
        return ['Standard', 'Landscape', 'Portrait', 'Night', 'Other'][num(raw)] || String(raw);
      case 'Contrast':
      case 'Saturation':
      case 'Sharpness':
        return ['Normal', 'Low', 'High'][num(raw)] || String(raw);
      case 'CustomRendered':
        return num(raw) === 0 ? 'Normal' : num(raw) === 1 ? 'Custom' : String(raw);
      case 'SubjectDistanceRange':
        return ['Unknown', 'Macro', 'Close', 'Distant'][num(raw)] || String(raw);
      case 'SensingMethod':
        return ['Undefined', 'Monochrome area', 'One-chip color area', 'Two-chip color area', 'Three-chip color area', 'Color sequential area', 'Monochrome linear', 'Trilinear', 'Color sequential linear'][num(raw)] || String(raw);
      case 'FlashEnergy':
        return dec(rational(raw), 1);
      case 'SubjectDistance':
        return dec(rational(raw), 2) + ' m';
      case 'DigitalZoomRatio':
        v = rational(raw);
        return v ? dec(v, 2) : 'None';
      case 'DateTimeOriginal':
      case 'CreateDate':
      case 'ModifyDate':
        return exifDate(String(raw));
      case 'OffsetTime':
      case 'OffsetTimeOriginal':
      case 'OffsetTimeDigitized':
        return String(raw);
      case 'ExifVersion':
      case 'FlashpixVersion':
        return isBytes(raw) ? asciiOf(raw) : String(raw);
      case 'ComponentsConfiguration':
        return isBytes(raw) ? asciiOf(raw).split('').join(', ') : String(raw);
      case 'UserComment':
        if (isBytes(raw)) {
          var head = asciiOf(raw.subarray(0, 8));
          var body = raw.subarray(8);
          if (head.indexOf('UNICODE') === 0) return decodeText(body).replace(/\0/g, '').trim();
          if (head.indexOf('ASCII') === 0) return trimNulls(asciiOf(body));
          return trimNulls(decodeText(body));
        }
        return String(raw);
      case 'MakerNote':
        return 'Binary data ' + (isBytes(raw) ? raw.length : 0) + ' bytes';
      case 'GPSLatitude':
      case 'GPSLongitude':
        return dms(raw, '');
      case 'GPSAltitude':
        return raw;
      case 'GPSAltitudeRef':
        return num(raw) === 0 ? 'Above Sea Level' : 'Below Sea Level';
      case 'GPSVersionID':
        return Array.isArray(raw) ? raw.join('.') : String(raw);
      case 'GPSTimeStamp':
        return Array.isArray(raw) ? raw.map(function (r) { return pad2(Math.floor(rational([r]))); }).join(':') : String(raw);
      case 'GPSDateStamp':
        return String(raw).replace(/:/g, ':');
      case 'GPSDOP':
      case 'GPSHPositioningError':
        return dec(rational(raw), 2);
      case 'GPSSpeed':
      case 'GPSTrack':
      case 'GPSImgDirection':
        return dec(rational(raw), 2);
      case 'FileSource':
        return num(raw) === 3 ? 'Digital Camera' : String(raw);
      case 'SceneType':
        return num(raw) === 1 ? 'Directly photographed' : String(raw);
      case 'ImageDescription':
      case 'Make':
      case 'Model':
      case 'Software':
      case 'Artist':
      case 'Copyright':
      case 'LensModel':
      case 'LensMake':
      case 'LensSerialNumber':
      case 'OwnerName':
      case 'SerialNumber':
      case 'ImageUniqueID':
      case 'XPTitle':
      case 'XPComment':
      case 'XPAuthor':
      case 'XPKeywords':
      case 'XPSubject':
        return String(raw);
      default:
        if (isBytes(raw)) return raw.length > 32 ? 'Binary data ' + raw.length + ' bytes' : bytesToHex(raw);
        if (Array.isArray(raw)) {
          if (Array.isArray(raw[0])) return raw.map(function (r) { return dec(rational([r]), 4); }).join(' ');
          return raw.join(', ');
        }
        return String(raw);
    }
  }

  function exifDate(s) {
    // "2023:07:11 08:51:18" -> "2023-07-11 08:51:18"
    var m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s);
    if (!m) return s;
    return m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] + ':' + m[6];
  }

  /* ---------------------------------------------------------------- *
   * XMP
   * ---------------------------------------------------------------- */

  function parseXmp(text, target) {
    var props = [
      ['CreatorTool', /<xmp:CreatorTool>([^<]+)<\/xmp:CreatorTool>/i],
      ['Creator', /<dc:creator>\s*<rdf:Seq>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/i],
      ['Rights', /<dc:rights>\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/i],
      ['Title', /<dc:title>\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/i],
      ['Description', /<dc:description>\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]+)<\/rdf:li>/i],
      ['DateCreated', /<photoshop:DateCreated>([^<]+)<\/photoshop:DateCreated>/i],
      ['GPSLatitude', /<exif:GPSLatitude>([^<]+)<\/exif:GPSLatitude>/i],
      ['GPSLongitude', /<exif:GPSLongitude>([^<]+)<\/exif:GPSLongitude>/i]
    ];
    for (var i = 0; i < props.length; i++) {
      var m = props[i][1].exec(text);
      if (m) target.groups.xmp.push({ name: props[i][0], value: decodeEntities(m[1].trim()) });
    }
  }

  function decodeEntities(s) {
    return s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function newTarget() {
    return {
      groups: { ifd0: [], exif: [], gps: [], ifd1: [], xmp: [], png: [], webp: [], gif: [] },
      gps: { latRef: '', lonRef: '', altRef: null }
    };
  }

  /* ---------------------------------------------------------------- *
   * JPEG
   * ---------------------------------------------------------------- */

  function parseJpeg(bytes, target) {
    var len = bytes.length;
    var i = 2;
    var metadataBytes = 0;
    var iccBytes = 0;
    var info = { width: 0, height: 0, bits: null, colorType: null, segments: [] };
    var appMarkerNames = {
      0xe0: 'APP0', 0xe1: 'APP1', 0xe2: 'APP2', 0xe3: 'APP3', 0xe4: 'APP4', 0xe5: 'APP5',
      0xe6: 'APP6', 0xe7: 'APP7', 0xe8: 'APP8', 0xe9: 'APP9', 0xea: 'APP10', 0xeb: 'APP11',
      0xec: 'APP12', 0xed: 'APP13', 0xee: 'APP14', 0xef: 'APP15'
    };

    while (i < len - 1) {
      if (bytes[i] !== 0xff) { i++; continue; }
      var marker = bytes[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xd9) break;
      if (marker === 0xda) break; // start of scan

      var segLen = (bytes[i + 2] << 8) | bytes[i + 3];
      if (segLen < 2 || i + 2 + segLen > len) break;
      var payload = bytes.subarray(i + 4, i + 2 + segLen);
      var segName = appMarkerNames[marker] || ('0x' + marker.toString(16));

      if (marker >= 0xe0 && marker <= 0xef) {
        var sig = payload.length >= 4 ? asciiOf(payload.subarray(0, 4)) : '';
        var isExif = marker === 0xe1 && sig.indexOf('Exif') === 0;
        var isXmp = marker === 0xe1 && asciiOf(payload.subarray(0, 29)).indexOf('http://ns.adobe.com/xap/1.0/') === 0;
        var isIcc = marker === 0xe2 && asciiOf(payload.subarray(0, 11)).indexOf('ICC_PROFILE') === 0;
        var counted = marker !== 0xe0;
        if (counted) metadataBytes += segLen + 2;
        if (isIcc) iccBytes += segLen + 2;
        if (isExif) {
          parseTiff(payload, 6, target);
        } else if (isXmp) {
          parseXmp(decodeText(payload.subarray(29)), target);
        }
        info.segments.push({ marker: segName, size: segLen + 2, counted: counted });
      } else if (marker === 0xfe) {
        metadataBytes += segLen + 2;
        info.segments.push({ marker: 'COM', size: segLen + 2, counted: true });
        var comment = trimNulls(decodeText(payload));
        if (comment) target.groups.ifd0.push({ name: 'Comment', value: comment });
      } else if (marker === 0xee && asciiOf(payload.subarray(0, 5)) === 'Adobe') {
        // Adobe APP14
      } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        // SOF
        info.bits = payload[0];
        info.height = (payload[1] << 8) | payload[2];
        info.width = (payload[3] << 8) | payload[4];
      }
      i += 2 + segLen;
    }

    info.metadataBytes = metadataBytes;
    info.iccBytes = iccBytes;
    return info;
  }

  /* ---------------------------------------------------------------- *
   * PNG
   * ---------------------------------------------------------------- */

  function parsePng(bytes, target) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var i = 8;
    var info = { width: 0, height: 0, metadataBytes: 0, iccBytes: 0, segments: [] };
    var colorTypes = { 0: 'Grayscale', 2: 'RGB', 3: 'Palette', 4: 'Grayscale with Alpha', 6: 'RGB with Alpha' };
    while (i + 8 <= bytes.length) {
      var clen = dv.getUint32(i);
      var type = asciiOf(bytes.subarray(i + 4, i + 8));
      if (i + 12 + clen > bytes.length) break;
      var data = bytes.subarray(i + 8, i + 8 + clen);
      if (type === 'IHDR') {
        info.width = dv.getUint32(i + 8);
        info.height = dv.getUint32(i + 12);
        info.bits = data[8];
        info.colorType = colorTypes[data[9]] || String(data[9]);
        target.groups.png.push({ name: 'BitDepth', value: String(data[8]) });
        target.groups.png.push({ name: 'ColorType', value: info.colorType });
        target.groups.png.push({ name: 'Interlace', value: data[12] ? 'Adam7' : 'Noninterlaced' });
      } else if (type === 'eXIf') {
        var start = 0;
        if (data.length > 6 && asciiOf(data.subarray(0, 4)) === 'Exif') start = 6;
        parseTiff(data.subarray(start), 0, target);
        info.metadataBytes += clen + 12;
      } else if (type === 'iCCP') {
        info.iccBytes += clen + 12;
        info.metadataBytes += clen + 12;
      } else if (type === 'tEXt') {
        var zero = data.indexOf(0);
        var key = zero >= 0 ? asciiOf(data.subarray(0, zero)) : 'Text';
        var val = zero >= 0 ? trimNulls(asciiOf(data.subarray(zero + 1))) : '';
        if (val) target.groups.png.push({ name: key, value: val });
        info.metadataBytes += clen + 12;
      } else if (type === 'iTXt' || type === 'zTXt') {
        var z = data.indexOf(0);
        var key2 = z >= 0 ? asciiOf(data.subarray(0, z)) : 'Text';
        var text = '';
        if (type === 'iTXt' && z >= 0) {
          var rest = data.subarray(z + 1);
          // compression flag, method, languageTag\0, translated\0, text
          var p = 2;
          while (p < rest.length && rest[p] !== 0) p++;
          p++;
          while (p < rest.length && rest[p] !== 0) p++;
          p++;
          text = trimNulls(decodeText(rest.subarray(p)));
        }
        if (text) target.groups.png.push({ name: key2, value: text });
        info.metadataBytes += clen + 12;
      } else if (type === 'tIME') {
        info.metadataBytes += clen + 12;
      } else if (type === 'pHYs') {
        info.metadataBytes += clen + 12;
      } else if (type === 'gAMA') {
        target.groups.png.push({ name: 'Gamma', value: dec(dv.getUint32(i + 8) / 100000, 2) });
      }
      info.segments.push({ marker: type, size: clen + 12 });
      i += 12 + clen;
      if (type === 'IEND') break;
    }
    return info;
  }

  /* ---------------------------------------------------------------- *
   * WebP
   * ---------------------------------------------------------------- */

  function parseWebp(bytes, target) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var info = { width: 0, height: 0, metadataBytes: 0, iccBytes: 0, segments: [] };
    var fourcc = asciiOf(bytes.subarray(0, 4));
    if (fourcc !== 'RIFF') return info;
    var i = 12;
    while (i + 8 <= bytes.length) {
      var id = asciiOf(bytes.subarray(i, i + 4));
      var size = dv.getUint32(i + 4, true);
      var data = bytes.subarray(i + 8, Math.min(bytes.length, i + 8 + size));
      if (id === 'VP8X') {
        info.width = 1 + (data[4] | (data[5] << 8) | (data[6] << 16));
        info.height = 1 + (data[7] | (data[8] << 8) | (data[9] << 16));
      } else if (id === 'VP8 ') {
        if (data.length > 10) {
          info.width = ((data[6] | (data[7] << 8)) & 0x3fff);
          info.height = ((data[8] | (data[9] << 8)) & 0x3fff);
        }
      } else if (id === 'VP8L') {
        if (data.length > 5) {
          var b = data;
          info.width = 1 + (((b[2] & 0x3f) << 8) | b[1]);
          info.height = 1 + (((b[4] & 0x0f) << 10) | (b[3] << 2) | ((b[2] & 0xc0) >> 6));
        }
      } else if (id === 'EXIF') {
        var start = 0;
        if (data.length > 6 && asciiOf(data.subarray(0, 4)) === 'Exif') start = 6;
        parseTiff(data.subarray(start), 0, target);
        info.metadataBytes += size + 8;
      } else if (id === 'XMP ') {
        parseXmp(decodeText(data), target);
        info.metadataBytes += size + 8;
      } else if (id === 'ICCP') {
        info.iccBytes += size + 8;
        info.metadataBytes += size + 8;
      }
      info.segments.push({ marker: id, size: size + 8 });
      i += 8 + size + (size % 2);
    }
    return info;
  }

  /* ---------------------------------------------------------------- *
   * GIF
   * ---------------------------------------------------------------- */

  function parseGif(bytes, target) {
    var info = { width: 0, height: 0, metadataBytes: 0, iccBytes: 0, segments: [] };
    if (bytes.length < 13) return info;
    info.width = bytes[6] | (bytes[7] << 8);
    info.height = bytes[8] | (bytes[9] << 8);
    return info;
  }

  /* ---------------------------------------------------------------- *
   * Public API
   * ---------------------------------------------------------------- */

  function detectFormat(bytes, fileName) {
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'JPEG';
    if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'PNG';
    if (bytes.length > 12 && asciiOf(bytes.subarray(0, 4)) === 'RIFF' && asciiOf(bytes.subarray(8, 12)) === 'WEBP') return 'WEBP';
    if (bytes.length > 4 && asciiOf(bytes.subarray(0, 3)) === 'GIF') return 'GIF';
    if (bytes.length > 4 && (asciiOf(bytes.subarray(0, 4)) === 'II*\0' || asciiOf(bytes.subarray(0, 4)) === 'MM\0*')) return 'TIFF';
    var ext = (fileName || '').split('.').pop().toLowerCase();
    var map = { jpg: 'JPEG', jpeg: 'JPEG', png: 'PNG', webp: 'WEBP', gif: 'GIF', tif: 'TIFF', tiff: 'TIFF' };
    return map[ext] || 'Unknown';
  }

  var MIME = {
    JPEG: 'image/jpeg',
    PNG: 'image/png',
    WEBP: 'image/webp',
    GIF: 'image/gif',
    TIFF: 'image/tiff'
  };

  function parse(bytes, fileName) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
    var format = detectFormat(bytes, fileName);
    var target = newTarget();
    var info;

    if (format === 'JPEG') {
      info = parseJpeg(bytes, target);
    } else if (format === 'PNG') {
      info = parsePng(bytes, target);
    } else if (format === 'WEBP') {
      info = parseWebp(bytes, target);
    } else if (format === 'GIF') {
      info = parseGif(bytes, target);
    } else if (format === 'TIFF') {
      target.groups.ifd0.push({ name: 'FileType', value: 'TIFF' });
      parseTiff(bytes, 0, target);
      var w = findTag(target, 'ImageWidth');
      var h = findTag(target, 'ImageHeight');
      info = { width: w ? parseInt(w, 10) : 0, height: h ? parseInt(h, 10) : 0, metadataBytes: 0, iccBytes: 0, segments: [] };
    } else {
      info = { width: 0, height: 0, metadataBytes: 0, iccBytes: 0, segments: [] };
    }

    if (!info.width && !info.height) {
      var ew = findRaw(target, 'ExifImageWidth') || findRaw(target, 'ImageWidth');
      var eh = findRaw(target, 'ExifImageHeight') || findRaw(target, 'ImageHeight');
      if (ew && eh) {
        info.width = parseInt(ew, 10);
        info.height = parseInt(eh, 10);
      }
    }

    var colorSpace = findTag(target, 'ColorSpace');
    if (!colorSpace && format === 'PNG') colorSpace = info.colorType || null;

    return {
      format: format,
      mime: MIME[format] || 'application/octet-stream',
      width: info.width || 0,
      height: info.height || 0,
      bitsPerSample: info.bits || null,
      colorSpace: colorSpace || null,
      metadataBytes: info.metadataBytes || 0,
      iccBytes: info.iccBytes || 0,
      segments: info.segments || [],
      groups: target.groups,
      gps: target.gps
    };
  }

  function findRaw(target, name) {
    var gs = ['ifd0', 'exif', 'gps'];
    for (var g = 0; g < gs.length; g++) {
      var list = target.groups[gs[g]];
      for (var i = 0; i < list.length; i++) {
        if (list[i].name === name) return list[i].raw !== undefined ? list[i].raw : list[i].value;
      }
    }
    return null;
  }

  function findTag(target, name) {
    var v = findRaw(target, name);
    if (v === null || v === undefined) return null;
    if (Array.isArray(v)) return v.join(', ');
    return String(v);
  }

  /* ---------------------------------------------------------------- *
   * Metadata stripping
   * ---------------------------------------------------------------- */

  function concat(parts) {
    var total = 0;
    for (var i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total);
    var p = 0;
    for (var j = 0; j < parts.length; j++) {
      out.set(parts[j], p);
      p += parts[j].length;
    }
    return out;
  }

  function stripJpeg(bytes) {
    var parts = [bytes.subarray(0, 2)];
    var i = 2;
    while (i < bytes.length) {
      if (bytes[i] !== 0xff) break;
      var marker = bytes[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        parts.push(bytes.subarray(i, i + 2));
        i += 2;
        continue;
      }
      if (marker === 0xd9) { parts.push(bytes.subarray(i, i + 2)); i += 2; break; }
      if (marker === 0xda) { parts.push(bytes.subarray(i)); i = bytes.length; break; }
      var segLen = (bytes[i + 2] << 8) | bytes[i + 3];
      if (segLen < 2 || i + 2 + segLen > bytes.length) break;
      var isMeta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (!isMeta) parts.push(bytes.subarray(i, i + 2 + segLen));
      i += 2 + segLen;
    }
    return concat(parts);
  }

  function stripPng(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var parts = [bytes.subarray(0, 8)];
    var i = 8;
    var keep = { IHDR: 1, PLTE: 1, IDAT: 1, IEND: 1, tRNS: 1, gAMA: 1, cHRM: 1, sRGB: 1, iCCP: 1, sBIT: 1, bKGD: 1 };
    while (i + 8 <= bytes.length) {
      var clen = dv.getUint32(i);
      var type = asciiOf(bytes.subarray(i + 4, i + 8));
      if (i + 12 + clen > bytes.length) break;
      if (keep[type]) parts.push(bytes.subarray(i, i + 12 + clen));
      i += 12 + clen;
      if (type === 'IEND') break;
    }
    return concat(parts);
  }

  function stripWebp(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var chunks = [];
    var i = 12;
    var total = 4; // "WEBP"
    while (i + 8 <= bytes.length) {
      var id = asciiOf(bytes.subarray(i, i + 4));
      var size = dv.getUint32(i + 4, true);
      var full = bytes.subarray(i, i + 8 + size + (size % 2));
      if (id !== 'EXIF' && id !== 'XMP ') {
        chunks.push(full);
        total += full.length;
      }
      i += 8 + size + (size % 2);
    }
    var header = new Uint8Array(12);
    header.set([0x52, 0x49, 0x46, 0x46], 0);
    new DataView(header.buffer).setUint32(4, total, true);
    header.set([0x57, 0x45, 0x42, 0x50], 8);
    return concat([header].concat(chunks));
  }

  function updateWebpFlags(out) {
    // clear EXIF (0x08) and XMP (0x04) flags in VP8X if present
    var dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
    var i = 12;
    while (i + 8 <= out.length) {
      var id = asciiOf(out.subarray(i, i + 4));
      if (id === 'VP8X') {
        out[i + 8] = out[i + 8] & ~0x0c;
        break;
      }
      var size = dv.getUint32(i + 4, true);
      i += 8 + size + (size % 2);
    }
    return out;
  }

  function strip(bytes, format) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
    var out = bytes;
    if (format === 'JPEG') out = stripJpeg(bytes);
    else if (format === 'PNG') out = stripPng(bytes);
    else if (format === 'WEBP') out = updateWebpFlags(stripWebp(bytes));
    return out;
  }

  return {
    parse: parse,
    strip: strip,
    detectFormat: detectFormat,
    formatShutter: formatShutter,
    dms: dms,
    decimalFromDms: decimalFromDms,
    rational: rational,
    exifDate: exifDate
  };
});
