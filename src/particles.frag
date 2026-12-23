in vec3 light;
in float shape;
in float spin;
out vec4 color;

void main(){
    vec2 p = gl_PointCoord * 2. - 1.;
    float d2 = dot(p,p);
    if (d2>1.) discard;
    float value;
    if (shape<.5) {
        value = exp(-4.8*d2)*(1.-d2*d2);
    } else if (shape<1.5) {
        // An eight-bladed star with a tiny white core and soft coloured fringe.
        float r = sqrt(d2);
        float c = cos(spin), s = sin(spin);
        vec2 q = abs(mat2(c,s,-s,c)*p);
        float x = min(q.x,q.y);
        float y = abs(q.x-q.y)*.707;
        float blade = exp(-x*(36.+27.*r)) + .65*exp(-y*(40.+36.*r));
        value = .26*exp(-7.*d2)+.92*exp(-40.*d2)
              + 1.6*blade*pow(1.-r,1.66);
    } else {
        value = exp(-162.*abs(p.y))*pow(1.-abs(p.x),2.)
              + .21*exp(-36.*abs(p.y)-6.*abs(p.x));
    }
    color = vec4(light*value,1.);
}