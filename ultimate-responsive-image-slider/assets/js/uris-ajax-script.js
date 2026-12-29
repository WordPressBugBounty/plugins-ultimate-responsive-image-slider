function uris_clone_run(post_id, triggerEl) {
	var i18n = (typeof uris_ajax_object !== 'undefined' && uris_ajax_object.i18n) ? uris_ajax_object.i18n : {};
	if (typeof uris_ajax_object === 'undefined' || !uris_ajax_object.ajax_url) {
		var cfgErr = i18n.config_error || 'Configuration error: Slider AJAX parameters are not loaded.';
		if (window.urispModal && typeof window.urispModal.alert === 'function') {
			window.urispModal.alert({ title: 'Error', message: cfgErr, type: 'danger' });
		} else {
			alert(cfgErr);
		}
		return false;
	}
	var confirmMsg = i18n.clone_confirm || 'Are you sure you want to duplicate this slider?';

	var executeClone = function() {
		var $btn = triggerEl ? jQuery(triggerEl) : jQuery('.urisp-clone-btn');
		var origHtml = $btn.length ? $btn.html() : '';
		if ($btn.length) {
			$btn.prop('disabled', true).addClass('urisp-loading');
			if ($btn.is('button')) {
				$btn.find('span:last').text(i18n.cloning || 'Duplicating...');
			} else if ($btn.is('a')) {
				$btn.text(i18n.cloning || 'Duplicating...');
			}
		}

		jQuery.ajax({
			type: 'post',
			dataType: 'json',
			url: uris_ajax_object.ajax_url,
			data: {
				action: 'uris_clone_slider',
				ursi_clone_post_id: post_id,
				nonce: uris_ajax_object.nonce
			},
			success: function(response) {
				if ($btn.length) {
					$btn.prop('disabled', false).removeClass('urisp-loading').html(origHtml);
				}
				if (response.success) {
					var dupId = (response.data && response.data.cloned_id) ? response.data.cloned_id : '';
					window.location.href = 'edit.php?post_type=ris_gallery&urisp_duplicated=' + dupId;
				} else {
					var msg = (response.data && response.data.message) ? response.data.message : 'Error duplicating slider.';
					if (window.urispModal && typeof window.urispModal.alert === 'function') {
						window.urispModal.alert({ title: 'Error', message: msg, type: 'danger' });
					} else {
						alert(msg);
					}
				}
			},
			error: function() {
				if ($btn.length) {
					$btn.prop('disabled', false).removeClass('urisp-loading').html(origHtml);
				}
				var errMsg = i18n.clone_error || 'An unexpected server error occurred while duplicating the slider.';
				if (window.urispModal && typeof window.urispModal.alert === 'function') {
					window.urispModal.alert({ title: 'Error', message: errMsg, type: 'danger' });
				} else {
					alert(errMsg);
				}
			}
		});
	};

	if (window.urispModal && typeof window.urispModal.confirm === 'function') {
		window.urispModal.confirm({
			title: 'Duplicate Slider',
			message: confirmMsg,
			confirmText: 'Duplicate',
			type: 'info'
		}, executeClone);
	} else if (confirm(confirmMsg)) {
		executeClone();
	}
	return false;
}

var urisp_form_is_dirty = false;
var urisp_preview_loaded = false;
window.urisp_slides_dirty = false;
window.urisp_slides_batch_in_flight = false;
var urisp_bypass_submit_intercept = false;

function urispShowNoticeModal(msg, title) {
	if (window.urispModal && typeof window.urispModal.alert === 'function') {
		window.urispModal.alert({ title: title || 'Error', message: msg, type: 'danger' });
	} else {
		alert(msg);
	}
}

// ==========================================
// Scalable Slide Serialization & Chunked AJAX Save
// ==========================================
window.urispCollectSlidesFromDOM = function() {
	var slides = [];
	jQuery('#uris-slides-container > li.uris-slide').each(function() {
		var $li = jQuery(this);
		slides.push({
			rpgp_image_id: parseInt($li.find('input[name="rpgp_image_id[]"]').val(), 10) || 0,
			slide_title: $li.find('input[name="rpgp_image_label[]"]').val() || '',
			slide_desc: $li.find('textarea[name="rpgp_image_desc[]"]').val() || '',
			rpgp_external_link: $li.find('input[name="rpgp_external_link[]"]').val() || '',
			slide_alt: $li.find('input[name="rpgp_image_alt[]"]').val() || '',
			slide_type: $li.find('input[name="rpgp_slide_type[]"]').val() || 'image',
			video_url: $li.find('input[name="rpgp_video_url[]"]').val() || '',
			orig_image_id: parseInt($li.find('input[name="rpgp_orig_image_id[]"]').val(), 10) || 0,
			orig_image_url: $li.find('input[name="rpgp_orig_image_url[]"]').val() || '',
			video_thumb_url: $li.find('input[name="rpgp_video_thumb_url[]"]').val() || '',
			cta_text: $li.find('input[name="rpgp_cta_text[]"]').val() || '',
			cta_url: $li.find('input[name="rpgp_cta_url[]"]').val() || '',
			cta_style: $li.find('input[name="rpgp_cta_style[]"]').val() || 'default',
			cta_target: $li.find('input[name="rpgp_cta_target[]"]').val() || '_blank'
		});
	});
	return slides;
};

window.urispSetSlideInputsDisabled = function(disabled) {
	jQuery('#uris-slides-container :input').prop('disabled', !!disabled);
};

function urispGetCurrentPostId() {
	var idFromField = parseInt(jQuery('#post_ID').val(), 10) || 0;
	if (idFromField > 0) {
		return idFromField;
	}
	return (typeof uris_ajax_object !== 'undefined' && uris_ajax_object.post_id) ? parseInt(uris_ajax_object.post_id, 10) || 0 : 0;
}

function urispGenerateSessionId() {
	return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function urispEnsureSaveProgressDOM() {
	if (jQuery('#urisp-save-progress-overlay').length) {
		return;
	}
	var html = '' +
		'<div id="urisp-save-progress-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:1000000; align-items:center; justify-content:center;">' +
		'  <div style="background:#ffffff; border-radius:12px; padding:28px 32px; width:min(420px, 90vw); box-shadow:0 20px 45px rgba(15,23,42,0.28); text-align:center; font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;">' +
		'    <div style="font-size:16px; font-weight:700; color:#0f172a; margin-bottom:8px;" id="urisp-save-progress-title">Saving Slides...</div>' +
		'    <div style="font-size:13px; color:#475569; margin-bottom:16px;" id="urisp-save-progress-text">Preparing...</div>' +
		'    <div style="width:100%; height:10px; background:#e2e8f0; border-radius:999px; overflow:hidden;">' +
		'      <div id="urisp-save-progress-bar" style="width:0%; height:100%; background:#4f46e5; transition:width 0.2s ease;"></div>' +
		'    </div>' +
		'  </div>' +
		'</div>';
	jQuery('body').append(html);
}

function urispShowSaveProgress(current, total, customText) {
	var i18n = (typeof uris_ajax_object !== 'undefined' && uris_ajax_object.i18n) ? uris_ajax_object.i18n : {};
	urispEnsureSaveProgressDOM();
	jQuery('#urisp-save-progress-title').text(i18n.saving_slides || 'Saving Slides...');
	var pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
	var text = customText;
	if (!text) {
		var tpl = i18n.saving_slides_progress || 'Saving slides: %1$d / %2$d';
		text = tpl.replace('%1$d', current).replace('%2$d', total);
	}
	jQuery('#urisp-save-progress-text').text(text);
	jQuery('#urisp-save-progress-bar').css('width', pct + '%');
	jQuery('#urisp-save-progress-overlay').css('display', 'flex');
}

function urispHideSaveProgress() {
	jQuery('#urisp-save-progress-overlay').hide();
}

window.urispSaveSlidesInBatches = function(slides, postId) {
	var deferred = jQuery.Deferred();
	var cfg = (typeof uris_ajax_object !== 'undefined') ? uris_ajax_object : {};
	var i18n = cfg.i18n || {};
	var ajaxUrl = cfg.ajax_url || (typeof ajaxurl !== 'undefined' ? ajaxurl : '/wp-admin/admin-ajax.php');
	var imagesNonce = cfg.images_nonce || jQuery('#urisp_images_nonce').val() || '';
	var expectedCount = slides.length;
	var batchSize = Math.max(25, parseInt(cfg.batch_size, 10) || 150);
	var restartsLeft = 3;
	var sessionId = urispGenerateSessionId();

	function shouldSplitForError(jqXHR, textStatus) {
		return jqXHR.status === 413 || jqXHR.status === 500 || jqXHR.status === 504 || textStatus === 'timeout' || textStatus === 'parsererror';
	}

	function runSession() {
		var totalBatches = Math.max(1, Math.ceil(expectedCount / batchSize));
		var batchIndex = 0;

		function sendNextBatch(retryOnce) {
			var start = batchIndex * batchSize;
			var chunk = slides.slice(start, start + batchSize);
			var isFinal = (batchIndex === totalBatches - 1);
			var sentSoFar = Math.min(expectedCount, start + chunk.length);

			urispShowSaveProgress(start, expectedCount, isFinal && expectedCount === 0 ? (i18n.saving_slides_commit || 'Finalizing gallery...') : undefined);

			jQuery.ajax({
				url: ajaxUrl,
				type: 'POST',
				dataType: 'json',
				timeout: 60000,
				data: {
					action: 'urisp_save_slides_batch',
					images_nonce: imagesNonce,
					post_id: postId,
					session_id: sessionId,
					batch_index: batchIndex,
					total_batches: totalBatches,
					expected_count: expectedCount,
					is_final: isFinal ? '1' : '0',
					slides_json: JSON.stringify(chunk)
				}
			}).done(function(response) {
				if (response && response.success && response.data) {
					if (isFinal) {
						urispShowSaveProgress(expectedCount, expectedCount, i18n.saving_slides_commit || 'Finalizing gallery...');
						deferred.resolve({
							token: response.data.token || '',
							count: response.data.count
						});
					} else {
						urispShowSaveProgress(sentSoFar, expectedCount);
						batchIndex++;
						sendNextBatch(true);
					}
				} else {
					var msg = (response && response.data && response.data.message) ? response.data.message : (i18n.saving_slides_error || 'Failed to save slides. Your existing gallery was NOT modified. Please try again.');
					deferred.reject(msg);
				}
			}).fail(function(jqXHR, textStatus) {
				if (batchSize > 25 && restartsLeft > 0 && shouldSplitForError(jqXHR, textStatus)) {
					restartsLeft--;
					batchSize = Math.max(25, Math.floor(batchSize / 2));
					sessionId = urispGenerateSessionId();
					var retryTpl = i18n.saving_slides_retry || 'Reducing batch size to %d and retrying...';
					urispShowSaveProgress(0, expectedCount, retryTpl.replace('%d', batchSize));
					setTimeout(runSession, 250);
				} else if (retryOnce && jqXHR.status !== 403 && jqXHR.status !== 400) {
					setTimeout(function() {
						sendNextBatch(false);
					}, 350);
				} else {
					var errMsg = i18n.saving_slides_error || 'Failed to save slides. Your existing gallery was NOT modified. Please try again.';
					deferred.reject(errMsg);
				}
			});
		}

		sendNextBatch(true);
	}

	runSession();
	return deferred.promise();
};

jQuery(document).ready(function($) {
	// Track changes on settings fields
	$('#post').on('change input', 'input, select, textarea', function() {
		urisp_form_is_dirty = true;
	});

	// Intercept #post form submit to serialize slides as JSON or chunked AJAX batches (supports 2k-3k+ images on low php.ini)
	if ($('#uris-slides-container').length) {
		$('#post').on('submit', function(e) {
			if (urisp_bypass_submit_intercept) {
				urisp_bypass_submit_intercept = false;
				return true;
			}
			if (window.urisp_slides_batch_in_flight) {
				e.preventDefault();
				return false;
			}

			if ($('#urisp-edit-slide-modal').hasClass('urisp-active') && typeof window.urisp_save_modal_data === 'function') {
				window.urisp_save_modal_data();
			}

			var slides = window.urispCollectSlidesFromDOM();
			var jsonStr = JSON.stringify(slides);
			var cfg = (typeof uris_ajax_object !== 'undefined') ? uris_ajax_object : {};
			var maxCount = parseInt(cfg.json_threshold_count, 10) || 200;
			var maxBytes = parseInt(cfg.json_threshold_bytes, 10) || 256000;
			var $form = $(this);

			// Path A: Small slider -> 1 single JSON hidden field
			if (slides.length <= maxCount && jsonStr.length <= maxBytes) {
				$('#urisp_slides_committed_token').val('');
				$('#urisp_slides_expected_count').val(String(slides.length));
				$('#urisp_slides_json').val(jsonStr);
				window.urispSetSlideInputsDisabled(true);
				urisp_form_is_dirty = false;
				window.urisp_slides_dirty = false;

				setTimeout(function() {
					window.urispSetSlideInputsDisabled(false);
				}, 1500);
				return true;
			}

			// Path B: Large slider -> O(N) chunked AJAX staging + atomic commit, then native WP submit
			e.preventDefault();
			window.urisp_slides_batch_in_flight = true;

			var postId = urispGetCurrentPostId();
			var submitter = (e.originalEvent && e.originalEvent.submitter) ? e.originalEvent.submitter : null;
			var submitterName = (submitter && submitter.name) ? submitter.name : '';
			var submitterVal = (submitter && typeof submitter.value !== 'undefined') ? submitter.value : '';

			if (!postId) {
				window.urisp_slides_batch_in_flight = false;
				urispShowNoticeModal((cfg.i18n && cfg.i18n.saving_slides_error) || 'Invalid slider ID. Please save the draft first.', 'Save Error');
				return false;
			}

			var $submitBtns = $('#publish, #save-post');
			$submitBtns.prop('disabled', true);

			window.urispSaveSlidesInBatches(slides, postId).done(function(res) {
				window.urisp_slides_batch_in_flight = false;
				$('#urisp_slides_json').val('');
				$('#urisp_slides_expected_count').val(String(res.count));
				$('#urisp_slides_committed_token').val(res.token);
				window.urispSetSlideInputsDisabled(true);
				urisp_form_is_dirty = false;
				window.urisp_slides_dirty = false;

				$form.find('.urisp-temp-submitter').remove();
				if (submitterName) {
					$('<input>', {
						type: 'hidden',
						name: submitterName,
						value: submitterVal,
						'class': 'urisp-temp-submitter'
					}).appendTo($form);
				}

				urispHideSaveProgress();
				urisp_bypass_submit_intercept = true;
				$form[0].submit();
			}).fail(function(errMsg) {
				window.urisp_slides_batch_in_flight = false;
				urispHideSaveProgress();
				window.urispSetSlideInputsDisabled(false);
				$submitBtns.prop('disabled', false).removeClass('disabled');
				urispShowNoticeModal(errMsg, 'Save Error');
			});

			return false;
		});
	}

	function urisp_open_modal() {
		$('#urisp-preview-modal').addClass('urisp-active');
		$('body').css('overflow', 'hidden');
	}

	function urisp_close_modal() {
		$('#urisp-preview-modal').removeClass('urisp-active');
		if (!$('#urisp-edit-slide-modal').hasClass('urisp-active')) {
			$('body').css('overflow', '');
		}
	}

	$('#urisp-floating-preview-btn').on('click', function() {
		// If Edit Slide details modal is currently open, sync its data first!
		if ($('#urisp-edit-slide-modal').hasClass('urisp-active')) {
			if (typeof window.urisp_save_modal_data === 'function') {
				window.urisp_save_modal_data();
			}
			if (typeof window.urisp_close_edit_modal === 'function') {
				window.urisp_close_edit_modal();
			}
			urisp_form_is_dirty = true;
		}

		urisp_open_modal();

		var iframe = $('#urisp-preview-iframe');
		var currentSrc = iframe.attr('src');
		var dataSrc = iframe.attr('data-src');

		// If settings were modified while editing, save & reload
		if (urisp_form_is_dirty) {
			urisp_reload_preview();
		} else if (!currentSrc || currentSrc === 'about:blank') {
			// First time opening without modifications: load preview directly with zero delay!
			if (dataSrc) {
				$('#urisp-preview-overlay').css('display', 'flex');
				iframe.attr('src', dataSrc);
			}
		}
	});

	$('#urisp-close-preview-modal, #urisp-preview-modal-backdrop').on('click', function() {
		urisp_close_modal();
	});

	// ESC key closes preview
	$(document).on('keydown', function(e) {
		if (e.keyCode === 27 && $('#urisp-preview-modal').hasClass('urisp-active')) {
			urisp_close_modal();
			e.stopPropagation();
		}
	});

	$('#urisp-preview-iframe').on('load', function() {
		var src = $(this).attr('src');
		if (src && src !== 'about:blank') {
			urisp_preview_loaded = true;
			$('#urisp-preview-overlay').fadeOut(120);
		}
	});
});

var urisp_preview_timer = null;
function urisp_schedule_preview_reload() {
	if (!jQuery('#urisp-preview-modal').hasClass('urisp-active')) {
		return; // Don't reload if preview modal is closed
	}
	if (urisp_preview_timer) {
		clearTimeout(urisp_preview_timer);
	}
	urisp_preview_timer = setTimeout(function() {
		urisp_reload_preview();
	}, 750);
}
window.urisp_schedule_preview_reload = urisp_schedule_preview_reload;

function urisp_reload_preview() {
	var btn = jQuery('#urisp-refresh-preview');
	var icon = btn.find('.dashicons');
	icon.addClass('urisp-spin');
	btn.prop('disabled', true);
	jQuery('#urisp-preview-overlay').css('display', 'flex');

	if (typeof uris_ajax_object === 'undefined' || !uris_ajax_object.ajax_url) {
		jQuery('#urisp-preview-overlay').fadeOut(120);
		icon.removeClass('urisp-spin');
		btn.prop('disabled', false);
		return;
	}

	var currentPostId = urispGetCurrentPostId();
	var i18n = uris_ajax_object.i18n || {};

	// Build formData excluding raw per-slide inputs and transport fields
	var excludedNames = {
		'urisp_slides_json': true,
		'urisp_slides_expected_count': true,
		'urisp_slides_committed_token': true,
		'urisp_skip_slides': true
	};
	var $slideInputs = jQuery('#uris-slides-container :input');
	var formData = [];
	jQuery('#post').find('input, select, textarea').not($slideInputs).each(function() {
		if (!this.name || this.disabled || excludedNames[this.name]) {
			return;
		}
		var type = (this.type || '').toLowerCase();
		if ((type === 'checkbox' || type === 'radio') && !this.checked) {
			return;
		}
		if (type === 'file' || type === 'submit' || type === 'button' || type === 'reset') {
			return;
		}
		var val = jQuery(this).val();
		if (jQuery.isArray(val)) {
			for (var k = 0; k < val.length; k++) {
				formData.push({name: this.name, value: val[k]});
			}
		} else if (val !== null && typeof val !== 'undefined') {
			formData.push({name: this.name, value: val});
		}
	});
	formData.push({name: 'action', value: 'urisp_ajax_save_settings'});
	formData.push({name: 'nonce', value: uris_ajax_object.nonce || ''});
	formData.push({name: 'post_id', value: currentPostId});

	function sendPreviewSettingsSave() {
		jQuery.post(uris_ajax_object.ajax_url, formData, function(response) {
			if (response && response.success) {
				urisp_form_is_dirty = false;
				window.urisp_slides_dirty = false;
				var iframe = jQuery('#urisp-preview-iframe');
				var baseSrc = iframe.attr('data-src') || iframe.attr('src');
				if (baseSrc && baseSrc !== 'about:blank') {
					var cleanSrc = baseSrc.replace(/&_t=\d+/, '') + '&_t=' + new Date().getTime();
					iframe.attr('src', cleanSrc);
				}
			} else {
				var serverMessage = (response && response.data && typeof response.data === 'object' && response.data.message) ? response.data.message : '';
				var errNotice = serverMessage || i18n.preview_error || 'Failed to update live preview. Please update the post manually.';
				if (window.urispModal && window.urispModal.alert) {
					urispModal.alert({
						title: 'Preview Notice',
						message: errNotice,
						type: 'warning'
					});
				} else {
					alert(errNotice);
				}
				jQuery('#urisp-preview-overlay').fadeOut(120);
			}
		}).fail(function() {
			jQuery('#urisp-preview-overlay').fadeOut(120);
		}).always(function() {
			icon.removeClass('urisp-spin');
			btn.prop('disabled', false);
		});
	}

	if (!window.urisp_slides_dirty || !jQuery('#uris-slides-container').length) {
		formData.push({name: 'urisp_skip_slides', value: '1'});
		sendPreviewSettingsSave();
		return;
	}

	var slides = window.urispCollectSlidesFromDOM();
	var jsonStr = JSON.stringify(slides);
	var maxCount = parseInt(uris_ajax_object.json_threshold_count, 10) || 200;
	var maxBytes = parseInt(uris_ajax_object.json_threshold_bytes, 10) || 256000;

	if (slides.length <= maxCount && jsonStr.length <= maxBytes) {
		formData.push({name: 'urisp_slides_expected_count', value: String(slides.length)});
		formData.push({name: 'urisp_slides_json', value: jsonStr});
		sendPreviewSettingsSave();
	} else {
		window.urispSaveSlidesInBatches(slides, currentPostId).done(function(res) {
			urispHideSaveProgress();
			formData.push({name: 'urisp_slides_expected_count', value: String(res.count)});
			formData.push({name: 'urisp_slides_committed_token', value: res.token});
			sendPreviewSettingsSave();
		}).fail(function(errMsg) {
			urispHideSaveProgress();
			jQuery('#urisp-preview-overlay').fadeOut(120);
			icon.removeClass('urisp-spin');
			btn.prop('disabled', false);
			urispShowNoticeModal(errMsg, 'Preview Notice');
		});
	}
}