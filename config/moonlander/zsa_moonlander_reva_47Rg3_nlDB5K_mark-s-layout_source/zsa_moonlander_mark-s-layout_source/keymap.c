#include QMK_KEYBOARD_H
#include "version.h"
#define MOON_LED_LEVEL LED_LEVEL
#ifndef ZSA_SAFE_RANGE
#define ZSA_SAFE_RANGE SAFE_RANGE
#endif

enum custom_keycodes {
  RGB_SLD = ZSA_SAFE_RANGE,
  ST_MACRO_0,
};



#define DUAL_FUNC_0 LT(2, KC_F12)
#define DUAL_FUNC_1 LT(10, KC_F13)

const uint16_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = {
  [0] = LAYOUT_moonlander(
    KC_TRANSPARENT, KC_1,           KC_2,           KC_3,           KC_4,           KC_5,           KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_6,           KC_7,           KC_8,           KC_9,           KC_0,           QK_BOOT,
    KC_ESCAPE,      KC_Q,           KC_W,           KC_E,           KC_R,           KC_T,           KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_Y,           KC_U,           KC_I,           KC_O,           KC_P,           KC_BSLS,
    MEH_T(KC_BSPC), MT(MOD_LGUI, KC_A),MT(MOD_LALT, KC_S),MT(MOD_LCTL, KC_D),MT(MOD_LSFT, KC_F),KC_G,           KC_EQUAL,                                                                       KC_TRANSPARENT, KC_H,           MT(MOD_RSFT, KC_J),MT(MOD_RCTL, KC_K),MT(MOD_RALT, KC_L),MT(MOD_RGUI, KC_SCLN),MEH_T(KC_QUOTE),
    KC_TAB,         KC_Z,           KC_X,           KC_C,           KC_V,           KC_B,                                           KC_N,           KC_M,           KC_COMMA,       KC_DOT,         KC_SLASH,       KC_GRAVE,
    KC_RIGHT_ALT,   KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, LT(3, KC_ENTER),CW_TOGG,                                                                                                        LGUI(KC_SPACE), KC_SPACE,       KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    OSL(3),         TG(2),          KC_TRANSPARENT,                 KC_TRANSPARENT, KC_TRANSPARENT, OSL(1)
  ),
  [1] = LAYOUT_moonlander(
    KC_ESCAPE,      KC_F1,          KC_F2,          KC_F3,          KC_F4,          KC_F5,          KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_F6,          KC_F7,          KC_F8,          KC_F9,          KC_F10,         KC_F11,
    KC_TRANSPARENT, KC_EXLM,        KC_AT,          KC_HASH,        KC_DLR,         KC_PERC,        KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_CIRC,        KC_AMPR,        KC_ASTR,        KC_LPRN,        KC_RPRN,        KC_F12,
    KC_TRANSPARENT, KC_COLN,        KC_LPRN,        KC_LBRC,        KC_LCBR,        KC_MINUS,       KC_TRANSPARENT,                                                                 KC_TRANSPARENT, KC_UNDS,        KC_RCBR,        KC_RBRC,        KC_RPRN,        KC_SCLN,        KC_GRAVE,
    KC_TRANSPARENT, KC_COMMA,       KC_PLUS,        KC_EQUAL,       KC_TRANSPARENT, KC_TILD,                                        KC_QUES,        KC_LABK,        KC_RABK,        KC_PIPE,        KC_SLASH,       KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                                                                                                 RGB_TOG,        KC_TRANSPARENT, KC_DOT,         KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, TOGGLE_LAYER_COLOR,                RGB_SLD,        KC_TRANSPARENT, RGB_HUI
  ),
  [2] = LAYOUT_moonlander(
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, QK_BOOT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_MINUS,       KC_7,           KC_8,           KC_9,           KC_SLASH,       KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_MEDIA_PREV_TRACK,KC_MEDIA_PLAY_PAUSE,KC_MEDIA_NEXT_TRACK,KC_TRANSPARENT, KC_TRANSPARENT,                                                                 KC_TRANSPARENT, KC_PLUS,        KC_4,           KC_5,           KC_6,           KC_ASTR,        KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_AUDIO_VOL_DOWN,KC_AUDIO_VOL_UP,KC_AUDIO_MUTE,  KC_TRANSPARENT,                                 KC_EQUAL,       KC_1,           KC_2,           KC_3,           KC_0,           KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                                                                                                 KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                 KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT
  ),
  [3] = LAYOUT_moonlander(
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                                 KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, LALT(LCTL(LSFT(KC_Q))),LALT(LCTL(LSFT(KC_W))),DUAL_FUNC_0,    DUAL_FUNC_1,    ST_MACRO_0,     KC_TRANSPARENT,                                 KC_TRANSPARENT, LALT(LSFT(KC_MINUS)),LALT(LSFT(KC_EQUAL)),KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, LALT(LCTL(LSFT(KC_A))),LALT(LCTL(LSFT(KC_S))),LALT(LCTL(LSFT(KC_M))),LALT(LCTL(LSFT(KC_F))),LALT(LCTL(LSFT(KC_G))),KC_TRANSPARENT,                                                                 KC_TRANSPARENT, KC_LEFT,        KC_DOWN,        KC_UP,          KC_RIGHT,       KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, LALT(LCTL(LSFT(KC_Z))),LALT(LCTL(LSFT(KC_X))),LALT(LCTL(LSFT(KC_C))),LGUI(LSFT(KC_V)),LALT(LCTL(LSFT(KC_B))),                                LGUI(LSFT(KC_LBRC)),LGUI(LSFT(KC_RBRC)),KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT, LCTL(KC_LEFT),  KC_TRANSPARENT, KC_TRANSPARENT,                                                                                                 KC_TRANSPARENT, LGUI(KC_EQUAL), LGUI(KC_MINUS), LGUI(KC_KP_0),  KC_TRANSPARENT, KC_TRANSPARENT,
    KC_TRANSPARENT, KC_TRANSPARENT, KC_TRANSPARENT,                 KC_TRANSPARENT, KC_TRANSPARENT, LGUI(LCTL(LSFT(KC_4)))
  ),
};





extern rgb_config_t rgb_matrix_config;

RGB hsv_to_rgb_with_value(HSV hsv) {
  RGB rgb = hsv_to_rgb( hsv );
  float f = (float)rgb_matrix_config.hsv.v / UINT8_MAX;
  return (RGB){ f * rgb.r, f * rgb.g, f * rgb.b };
}

void keyboard_post_init_user(void) {
  rgb_matrix_enable();
}

const uint8_t PROGMEM ledmap[][RGB_MATRIX_LED_COUNT][3] = {
    [0] = { {168,248,231}, {168,248,231}, {134,247,214}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {0,255,242}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231}, {168,248,231} },

    [1] = { {41,255,238}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,0,0}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {0,0,0}, {0,249,255}, {0,0,0}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {41,255,238}, {0,249,255}, {0,249,255}, {0,249,255}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0} },

    [2] = { {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {41,255,238}, {41,255,238}, {41,255,238}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0}, {0,0,0} },

    [3] = { {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181}, {96,218,181} },

};

void set_layer_color(int layer) {
  for (int i = 0; i < RGB_MATRIX_LED_COUNT; i++) {
    HSV hsv = {
      .h = pgm_read_byte(&ledmap[layer][i][0]),
      .s = pgm_read_byte(&ledmap[layer][i][1]),
      .v = pgm_read_byte(&ledmap[layer][i][2]),
    };
    if (!hsv.h && !hsv.s && !hsv.v) {
        rgb_matrix_set_color( i, 0, 0, 0 );
    } else {
        RGB rgb = hsv_to_rgb_with_value(hsv);
        rgb_matrix_set_color(i, rgb.r, rgb.g, rgb.b);
    }
  }
}

bool rgb_matrix_indicators_user(void) {
  if (rawhid_state.rgb_control) {
      return false;
  }
  if (!keyboard_config.disable_layer_led) {
    switch (biton32(layer_state)) {
      case 0:
        set_layer_color(0);
        break;
      case 1:
        set_layer_color(1);
        break;
      case 2:
        set_layer_color(2);
        break;
      case 3:
        set_layer_color(3);
        break;
     default:
        if (rgb_matrix_get_flags() == LED_FLAG_NONE) {
          rgb_matrix_set_color_all(0, 0, 0);
        }
    }
  } else {
    if (rgb_matrix_get_flags() == LED_FLAG_NONE) {
      rgb_matrix_set_color_all(0, 0, 0);
    }
  }

  return true;
}




bool process_record_user(uint16_t keycode, keyrecord_t *record) {
  switch (keycode) {
  case QK_MODS ... QK_MODS_MAX:
    // Mouse and consumer keys (volume, media) with modifiers work inconsistently across operating systems,
    // this makes sure that modifiers are always applied to the key that was pressed.
    if (IS_CONSUMER_KEYCODE(QK_MODS_GET_BASIC_KEYCODE(keycode))) {
      if (record->event.pressed) {
        add_mods(QK_MODS_GET_MODS(keycode));
        send_keyboard_report();
        wait_ms(2);
        register_code(QK_MODS_GET_BASIC_KEYCODE(keycode));
        return false;
      } else {
        wait_ms(2);
        del_mods(QK_MODS_GET_MODS(keycode));
      }
    }
    break;
    case ST_MACRO_0:
    if (record->event.pressed) {
      SEND_STRING(SS_LCTL(SS_TAP(X_A))SS_DELAY(100)  SS_LSFT(SS_TAP(X_T)));
    }
    break;

    case DUAL_FUNC_0:
      if (record->tap.count > 0) {
        if (record->event.pressed) {
          register_code16(LALT(LCTL(LSFT(KC_E))));
        } else {
          unregister_code16(LALT(LCTL(LSFT(KC_E))));
        }
      } else {
        if (record->event.pressed) {
          register_code16(KC_LEFT_SHIFT);
        } else {
          unregister_code16(KC_LEFT_SHIFT);
        }
      }
      return false;
    case DUAL_FUNC_1:
      if (record->tap.count > 0) {
        if (record->event.pressed) {
          register_code16(KC_LEFT_GUI);
        } else {
          unregister_code16(KC_LEFT_GUI);
        }
      } else {
        if (record->event.pressed) {
          register_code16(KC_LEFT_SHIFT);
        } else {
          unregister_code16(KC_LEFT_SHIFT);
        }
      }
      return false;
    case RGB_SLD:
        if (rawhid_state.rgb_control) {
            return false;
        }
        if (record->event.pressed) {
            rgblight_mode(1);
        }
        return false;
  }
  return true;
}
