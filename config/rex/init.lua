rex.action({
  name = "sesh_pick",
  title = "Sesh Picker",
  category = "Sessions",
  run = function()
    local ok, err = rex.session.new_layer({
      bounds = { 0.1, 0.1, 0.8, 0.8 },
      focus = true,
      layout = rex.layout.block({
        flavor = "com.superlogical.terminal.shell",
        options = { command = { "/opt/homebrew/bin/sesh", "picker" } },
      }),
    })
    if ok == nil then
      error(err, 0)
    end
  end,
})

rex.bind("cmd+k", "sesh_pick")
