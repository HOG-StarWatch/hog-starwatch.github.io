/*
 * EXIF.local — application layer.
 *
 * Everything happens locally: no network request carries image data.
 * Responsibilities: file intake, report composition, table rendering, exports.
 */
(function () {
  'use strict';

  var MAX_BYTES = 60 * 1024 * 1024;

  var MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月',
    '7月', '8月', '9月', '10月', '11月', '12月'];

  var el = {};
  var state = { file: null, bytes: null, parsed: null, model: null, rows: [], sort: { key: 'name', dir: 1 } };

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */

  function $(id) {
    return document.getElementById(id);
  }

  function formatBytes(n) {
    if (n === null || n === undefined) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function prettyDate(raw) {
    if (!raw) return null;
    var m = /^(\d{4})[-:](\d{2})[-:](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(raw));
    if (!m) return null;
    var month = MONTHS[parseInt(m[2], 10) - 1] || m[2];
    return m[1] + '年' + month + parseInt(m[3], 10) + '日 ' + m[4] + ':' + m[5];
  }

  function notice(msg, kind) {
    if (!msg) {
      el.notice.hidden = true;
      el.notice.textContent = '';
      return;
    }
    el.notice.hidden = false;
    el.notice.textContent = msg;
    el.notice.className = 'notice' + (kind === 'info' ? ' is-info' : '');
  }

  function busy(on, label) {
    el.drop.classList.toggle('is-busy', !!on);
    el.dzProgress.hidden = !on;
    if (label) el.dzProgressText.textContent = label;
    el.dropInner.style.visibility = on ? 'hidden' : '';
    el.dzProgress.setAttribute('aria-hidden', on ? 'false' : 'true');
  }

  /* ------------------------------------------------------------------ *
   * Parsed metadata → view model
   * ------------------------------------------------------------------ */

  function find(parsed, name) {
    var order = ['exif', 'ifd0', 'gps', 'ifd1', 'xmp', 'png', 'webp'];
    for (var g = 0; g < order.length; g++) {
      var list = parsed.groups[order[g]] || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].name === name) return list[i];
      }
    }
    return null;
  }

  function val(parsed, name) {
    var t = find(parsed, name);
    if (!t) return null;
    if (Array.isArray(t.value)) return t.value.map(String).join(', ');
    return t.value;
  }

  function raw(parsed, name) {
    var t = find(parsed, name);
    return t ? t.raw : null;
  }

  function ratioOf(pair) {
    if (Array.isArray(pair) && pair.length === 2) return pair[1] ? pair[0] / pair[1] : 0;
    if (typeof pair === 'number') return pair;
    return 0;
  }

  function dmsDecimal(rawValue, ref) {
    if (!Array.isArray(rawValue) || rawValue.length < 3) return null;
    var deg = ratioOf(rawValue[0]) + ratioOf(rawValue[1]) / 60 + ratioOf(rawValue[2]) / 3600;
    if (ref === 'S' || ref === 'W') deg = -deg;
    return isFinite(deg) ? deg : null;
  }

  function rationalOf(rawValue) {
    if (Array.isArray(rawValue) && Array.isArray(rawValue[0]) && rawValue[0].length === 2) {
      return rawValue[0][1] ? rawValue[0][0] / rawValue[0][1] : null;
    }
    if (Array.isArray(rawValue) && typeof rawValue[0] === 'number') return rawValue[0];
    if (typeof rawValue === 'number') return rawValue;
    return null;
  }

  function coords(parsed) {
    var lat = dmsDecimal(raw(parsed, 'GPSLatitude'), (val(parsed, 'GPSLatitudeRef') || '').trim());
    var lon = dmsDecimal(raw(parsed, 'GPSLongitude'), (val(parsed, 'GPSLongitudeRef') || '').trim());
    if (lat === null || lon === null) return null;
    if (Math.abs(lat) < 1e-6 && Math.abs(lon) < 1e-6) return null;
    return { lat: lat, lon: lon };
  }

  /* Tags that some cameras use to expose the shutter actuation count. */
  var SHUTTER_TAGS = [
    'ShutterCount', 'ShutterActuations', 'ImageNumber', 'FileNumber',
    'TotalShutterReleases', 'ShutterReleaseCount', 'ActuationCount'
  ];

  function shutterInfo(parsed) {
    var hits = [];
    var groups = ['exif', 'ifd0', 'xmp', 'png'];
    for (var g = 0; g < groups.length; g++) {
      var list = parsed.groups[groups[g]] || [];
      for (var i = 0; i < list.length; i++) {
        if (SHUTTER_TAGS.indexOf(list[i].name) !== -1) {
          hits.push([list[i].name, list[i].value]);
        }
      }
    }

    var notes = [];
    var make = (val(parsed, 'Make') || '').toLowerCase();
    var model = val(parsed, 'Model') || '';
    if (make.indexOf('nikon') !== -1 || make.indexOf('sony') !== -1 || make.indexOf('pentax') !== -1) {
      notes.push('该品牌的快门数通常写在 MakerNote 私有段，本工具只读取标准 EXIF 字段。');
    }
    if (!hits.length) {
      notes.push('标准字段里没有快门数；手机照片通常不记录该值。');
    }
    if (model) notes.push('机身：' + model + '（快门数用于评估单反 / 微单的磨损程度）');

    if (!hits.length) hits.push(['状态', '未记录']);
    return { hits: hits, notes: notes };
  }

  function buildModel(file, parsed, previewSrc) {
    var size = file.size || (state.bytes ? state.bytes.length : 0);
    var gps = coords(parsed);
    var metaBytes = parsed.metadataBytes || 0;
    var percent = size ? Math.round((metaBytes / size) * 1000) / 10 : 0;
    var shot = val(parsed, 'DateTimeOriginal') || val(parsed, 'CreateDate') || val(parsed, 'ModifyDate');
    var alt = rationalOf(raw(parsed, 'GPSAltitude'));
    var tagCount = 0;
    Object.keys(parsed.groups || {}).forEach(function (k) {
      tagCount += (parsed.groups[k] || []).length;
    });

    var camera = [
      ['厂商', val(parsed, 'Make')],
      ['机型', val(parsed, 'Model')],
      ['镜头', val(parsed, 'LensModel') || val(parsed, 'Lens')],
      ['镜头序列号', val(parsed, 'LensSerialNumber')],
      ['机身序列号', val(parsed, 'SerialNumber') || val(parsed, 'BodySerialNumber')],
      ['处理软件', val(parsed, 'Software')],
      ['作者', val(parsed, 'Artist') || val(parsed, 'OwnerName')],
      ['版权', val(parsed, 'Copyright')]
    ];

    var exposure = [
      ['光圈', val(parsed, 'FNumber') ? 'f/' + val(parsed, 'FNumber') : null],
      ['快门', val(parsed, 'ExposureTime')],
      ['ISO', val(parsed, 'ISO')],
      ['焦距', val(parsed, 'FocalLength')],
      ['等效焦距', val(parsed, 'FocalLengthIn35mmFormat')],
      ['曝光补偿', val(parsed, 'ExposureCompensation')],
      ['曝光模式', val(parsed, 'ExposureProgram')],
      ['测光模式', val(parsed, 'MeteringMode')],
      ['闪光灯', val(parsed, 'Flash')],
      ['白平衡', val(parsed, 'WhiteBalance')],
      ['拍摄时间', prettyDate(shot)]
    ];

    var location = [
      ['纬度', gps ? gps.lat.toFixed(6) : null],
      ['经度', gps ? gps.lon.toFixed(6) : null],
      ['海拔', alt !== null ? Math.round(alt * 10) / 10 + ' m' : null],
      ['拍摄方向', val(parsed, 'GPSImgDirection')],
      ['定位时间', val(parsed, 'GPSDateStamp')],
      ['地图基准', val(parsed, 'GPSMapDatum')]
    ];

    var fileInfo = [
      ['格式', parsed.format],
      ['MIME', parsed.mime],
      ['尺寸', parsed.width && parsed.height ? parsed.width + ' × ' + parsed.height + ' px' : null],
      ['像素', parsed.width && parsed.height ? ((parsed.width * parsed.height) / 1e6).toFixed(1) + ' MP' : null],
      ['文件大小', formatBytes(size)],
      ['色彩空间', val(parsed, 'ColorSpace')],
      ['方向', val(parsed, 'Orientation')],
      ['位深', parsed.bitsPerSample ? parsed.bitsPerSample + ' bit' : null]
    ];

    return {
      fileName: file.name || 'image',
      format: parsed.format,
      mime: parsed.mime,
      width: parsed.width,
      height: parsed.height,
      size: size,
      preview: previewSrc,
      metadataBytes: metaBytes,
      metadataPercent: percent,
      hasMetadata: metaBytes > 0 || tagCount > 0,
      tagCount: tagCount,
      truncated: !!(parsed.width && parsed.height ? false : true),
      gps: gps,
      camera: camera,
      exposure: exposure,
      location: location,
      file: fileInfo,
      shutter: shutterInfo(parsed),
      stripSupported: parsed.format === 'JPEG' || parsed.format === 'PNG' || parsed.format === 'WEBP'
    };
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function renderPairs(target, pairs) {
    var html = '';
    pairs.forEach(function (pair) {
      if (pair[1] === null || pair[1] === undefined || pair[1] === '') return;
      html += '<div class="row"><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>';
    });
    target.innerHTML = html || '<div class="row"><dt>—</dt><dd class="empty">无数据</dd></div>';
  }

  function renderFacts(model) {
    var facts = [
      { k: '尺寸', v: model.width && model.height ? model.width + '×' + model.height : '未知' },
      { k: '文件', v: formatBytes(model.size) },
      {
        k: '元数据',
        v: model.tagCount ? model.tagCount + ' 个标签 · ' + formatBytes(model.metadataBytes) : '无',
        cls: model.tagCount ? 'is-warn' : ''
      },
      { k: '定位', v: model.gps ? '含 GPS' : '不含', cls: model.gps ? 'is-warn' : '' }
    ];
    el.facts.innerHTML = facts.map(function (f) {
      return '<li><span class="k">' + esc(f.k) + '</span><span class="v ' + (f.cls || '') + '">' + esc(f.v) + '</span></li>';
    }).join('');
  }

  function renderReport(model) {
    el.fileName.textContent = model.fileName;
    el.fileSub.textContent = model.format + ' · ' + model.mime;
    el.thumb.src = model.preview;
    el.thumb.alt = model.fileName;

    renderFacts(model);
    renderPairs(el.cardCamera, model.camera);
    renderPairs(el.cardExposure, model.exposure);
    renderPairs(el.cardFile, model.file);
    renderPairs(el.cardLocation, model.location);

    el.mapActions.hidden = !model.gps;
    if (model.gps) {
      var lat = model.gps.lat.toFixed(6);
      var lon = model.gps.lon.toFixed(6);
      el.mapActions.innerHTML =
        '<a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=16/' + lat + '/' + lon + '">OpenStreetMap ↗</a>' +
        '<a target="_blank" rel="noopener noreferrer" href="https://maps.google.com/?q=' + lat + ',' + lon + '">Google Maps ↗</a>' +
        '<a target="_blank" rel="noopener noreferrer" href="https://www.bing.com/maps?cp=' + lat + '~' + lon + '&lvl=16">Bing Maps ↗</a>';
      el.gpsNote.hidden = false;
      el.gpsNote.textContent = '⚠ 这张照片含精确位置（' + lat + ', ' + lon + '），分享前建议先导出无元数据副本。';
    } else {
      el.gpsNote.hidden = true;
      el.mapActions.innerHTML = '';
    }

    var shutter = model.shutter;
    el.shutterCard.hidden = false;
    renderPairs(el.shutterBody, shutter.hits.concat(
      shutter.notes.map(function (n, i) { return ['说明' + (i ? i + 1 : ''), n]; })
    ));

    if (model.truncated) {
      el.thumb.removeAttribute('src');
      el.thumb.classList.add('is-broken');
      el.thumb.alt = '无法预览';
    } else {
      el.thumb.classList.remove('is-broken');
      el.thumb.src = model.preview;
      el.thumb.alt = model.fileName;
    }

    el.downloadClean.disabled = !model.stripSupported;
    el.downloadClean.title = model.stripSupported
      ? '导出已移除 EXIF / GPS 等元数据的副本'
      : '该格式不支持本地清除元数据';

    el.report.hidden = false;
  }

  function flattenFields(parsed) {
    var rows = [];
    var groups = [
      ['ifd0', 'IFD0'], ['exif', 'Exif'], ['gps', 'GPS'], ['ifd1', 'IFD1'],
      ['xmp', 'XMP'], ['png', 'PNG'], ['webp', 'WebP']
    ];
    groups.forEach(function (pair) {
      (parsed.groups[pair[0]] || []).forEach(function (tag) {
        var v = tag.value;
        if (Array.isArray(v)) v = v.map(String).join(', ');
        var binary = typeof v === 'string' && /^Binary data/.test(v);
        rows.push({
          name: tag.name,
          group: pair[1],
          value: v === null || v === undefined ? '—' : String(v),
          binary: binary
        });
      });
    });
    return rows;
  }

  function renderFields() {
    var query = (el.filter.value || '').trim().toLowerCase();
    var by = state.sort.key;
    var dir = state.sort.dir;
    var rows = state.rows.slice();

    if (query) {
      rows = rows.filter(function (r) {
        return r.name.toLowerCase().indexOf(query) !== -1 ||
          r.value.toLowerCase().indexOf(query) !== -1 ||
          r.group.toLowerCase().indexOf(query) !== -1;
      });
    }

    rows.sort(function (a, b) {
      var av = a[by].toLowerCase();
      var bv = b[by].toLowerCase();
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });

    el.fieldsBody.innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.group) + '</td>' +
        '<td class="' + (r.binary ? 'is-binary' : '') + '">' + esc(r.value) + '</td></tr>';
    }).join('') || '<tr><td colspan="3" class="empty">没有匹配的字段</td></tr>';

    el.fieldCount.textContent = rows.length + ' / ' + state.rows.length + ' 项';

    var ths = document.querySelectorAll('table.fields th.sortable');
    Array.prototype.forEach.call(ths, function (th) {
      if (th.getAttribute('data-sort') === by) {
        th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
      } else {
        th.removeAttribute('aria-sort');
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Intake
   * ------------------------------------------------------------------ */

  function processFile(file, bytes) {
    var parsed = window.JimplExif.parse(bytes, file.name);
    var preview = URL.createObjectURL(new Blob([bytes], { type: parsed.mime }));
    var model = buildModel({ name: file.name, size: bytes.length }, parsed, preview);
    return { parsed: parsed, model: model, bytes: bytes };
  }

  function show(ctx) {
    if (state.model && state.model.preview && state.model.preview.indexOf('blob:') === 0) {
      URL.revokeObjectURL(state.model.preview);
    }
    state.parsed = ctx.parsed;
    state.model = ctx.model;
    state.bytes = ctx.bytes;
    state.rows = flattenFields(ctx.parsed);
    state.sort = { key: 'name', dir: 1 };
    el.filter.value = '';

    renderReport(ctx.model);
    renderFields();
    notice('');
    if (history.replaceState) {
      history.replaceState(null, '', location.pathname + location.search + '#report');
    }
    el.report.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (!ctx.model.width || !ctx.model.height) {
      notice('这张图片无法完整解码（可能被截断或不是有效图片），下面只显示能读取到的部分。', 'info');
    } else if (!ctx.model.tagCount && !ctx.model.metadataBytes) {
      notice('这张图里没有找到任何元数据（多数社交平台会主动清除）。', 'info');
    }
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      notice('文件超过 60 MB 限制。');
      return;
    }
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|tiff?)$/i.test(file.name)) {
      notice('这不是受支持的图片格式。');
      return;
    }
    busy(true, '解析中…');
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var ctx = processFile(file, new Uint8Array(reader.result));
        busy(false);
        show(ctx);
      } catch (e) {
        busy(false);
        notice('解析失败：' + (e && e.message ? e.message : e));
      }
    };
    reader.onerror = function () {
      busy(false);
      notice('读取文件失败，请重试。');
    };
    reader.readAsArrayBuffer(file);
  }

  function handleUrl(url) {
    if (!url) {
      notice('请输入图片 URL。');
      return;
    }
    busy(true, '下载中…');
    fetch(url, { mode: 'cors' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      })
      .then(function (blob) {
        var name = decodeURIComponent((url.split('/').pop() || 'image.jpg').split('?')[0]) || 'image.jpg';
        var file = new File([blob], name, { type: blob.type || 'image/jpeg' });
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var ctx = processFile(file, new Uint8Array(reader.result));
            busy(false);
            show(ctx);
          } catch (e) {
            busy(false);
            notice('解析失败：' + (e && e.message ? e.message : e));
          }
        };
        reader.readAsArrayBuffer(blob);
      })
      .catch(function (err) {
        busy(false);
        notice('下载失败（目标站可能未开启 CORS）：' + (err && err.message ? err.message : err));
      });
  }

  /* ------------------------------------------------------------------ *
   * Exports
   * ------------------------------------------------------------------ */

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  }

  function cleanedName(name) {
    return name.replace(/(\.[^.]+)?$/, function (m) { return '-clean' + (m || ''); });
  }

  function downloadClean() {
    if (!state.model || !state.bytes) return;
    var clean = window.JimplExif.strip(state.bytes, state.model.format);
    download(new Blob([clean], { type: state.model.mime }), cleanedName(state.model.fileName));
    notice('已导出 ' + cleanedName(state.model.fileName) + '：' +
      formatBytes(state.bytes.length) + ' → ' + formatBytes(clean.length), 'info');
  }

  function downloadJson() {
    if (!state.model) return;
    var report = {
      generatedBy: 'EXIF.local',
      generatedAt: new Date().toISOString(),
      file: {
        name: state.model.fileName,
        format: state.model.format,
        mime: state.model.mime,
        width: state.model.width,
        height: state.model.height,
        bytes: state.model.size
      },
      metadata: {
        bytes: state.model.metadataBytes,
        percent: state.model.metadataPercent
      },
      gps: state.model.gps,
      fields: state.rows.map(function (r) {
        return { group: r.group, tag: r.name, value: r.value };
      })
    };
    download(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), 'exif-report.json');
    notice('已下载 JSON 报告。', 'info');
  }

  /* ------------------------------------------------------------------ *
   * Wiring
   * ------------------------------------------------------------------ */

  function cache() {
    ['drop', 'dz-progress', 'dz-progress-text', 'file-input', 'notice', 'report', 'thumb',
      'file-name', 'file-sub', 'facts', 'card-camera', 'card-exposure', 'card-location',
      'card-file', 'map-actions', 'gps-note', 'shutter-card', 'shutter-body', 'fields-body',
      'field-count', 'filter', 'download-clean', 'download-report', 'reset', 'url-input',
      'url-btn', 'samples'].forEach(function (id) {
      el[id.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); })] = $(id);
    });
    el.dropInner = document.querySelector('.dz-inner');
  }

  function renderSamples() {
    var list = window.JIMPL_SAMPLES || [];
    if (!el.samples) return;
    list.forEach(function (s) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.innerHTML = '<img alt="" src="' + s.src + '"><span>' + esc(s.label) +
        ' <small>' + esc(s.hint) + '</small></span>';
      btn.addEventListener('click', function () {
        busy(true, '载入示例…');
        setTimeout(function () {
          var bin = atob(s.src.split(',')[1]);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          var ctx = processFile({ name: s.name, size: bytes.length }, bytes);
          busy(false);
          show(ctx);
        }, 40);
      });
      el.samples.appendChild(btn);
    });
  }

  function wire() {
    el.drop.addEventListener('click', function () {
      el.fileInput.click();
    });
    el.drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.fileInput.click();
      }
    });
    el.fileInput.addEventListener('change', function () {
      if (el.fileInput.files && el.fileInput.files[0]) handleFile(el.fileInput.files[0]);
      el.fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach(function (evt) {
      window.addEventListener(evt, function (e) {
        e.preventDefault();
        el.drop.classList.add('is-drag');
      });
    });
    window.addEventListener('dragleave', function (e) {
      if (!e.relatedTarget) el.drop.classList.remove('is-drag');
    });
    window.addEventListener('drop', function (e) {
      e.preventDefault();
      el.drop.classList.remove('is-drag');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    window.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) {
            handleFile(f);
            e.preventDefault();
          }
          return;
        }
      }
    });

    el.urlBtn.addEventListener('click', function () {
      handleUrl((el.urlInput.value || '').trim());
    });
    el.urlInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') handleUrl((el.urlInput.value || '').trim());
    });

    el.filter.addEventListener('input', renderFields);
    Array.prototype.forEach.call(document.querySelectorAll('table.fields th.sortable'), function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        state.sort = { key: key, dir: state.sort.key === key ? -state.sort.dir : 1 };
        renderFields();
      });
    });

    el.downloadClean.addEventListener('click', downloadClean);
    el.downloadReport.addEventListener('click', downloadJson);
    el.reset.addEventListener('click', function () {
      if (state.model && state.model.preview && state.model.preview.indexOf('blob:') === 0) {
        URL.revokeObjectURL(state.model.preview);
      }
      state = { file: null, bytes: null, parsed: null, model: null, rows: [], sort: { key: 'name', dir: 1 } };
      el.report.hidden = true;
      el.notice.hidden = true;
      el.thumb.removeAttribute('src');
      el.urlInput.value = '';
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    cache();
    renderSamples();
    wire();
  });
})();
