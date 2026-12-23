uniform sampler2D field;
uniform vec2 delta;
in vec2 uv;
out vec4 color;
void main(){
    // Each lobe spans four input texels through bilinear filtering.
    vec2 d = delta*.88;
    vec3 s = texture(field,uv).rgb*4.;
    s += texture(field,uv+d).rgb + texture(field,uv-d).rgb;
    s += texture(field,uv+vec2(d.x,-d.y)).rgb + texture(field,uv+vec2(-d.x,d.y)).rgb;
    s += (texture(field,uv+vec2(d.x,0.)).rgb + texture(field,uv-vec2(d.x,0.)).rgb
        + texture(field,uv+vec2(0.,d.y)).rgb + texture(field,uv-vec2(0.,d.y)).rgb)*2.;
    color = vec4(s*.0625,1.);
}