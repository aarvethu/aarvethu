@flow:ADM-GROWTH-METRICS @role:admin @ui-verified
Feature: Save growth metric definitions
  As a Super Admin I want to define the growth metrics so that the college profile is scored against the right measures.

  Background:
    Given I am signed in as a Super Admin and I open the "Growth" tab of the Admin console

  Scenario: Admin sees the metrics
    Then I see "Metrics" with the note "Each row wires to a code data source and sets a threshold per level."
    And I see each metric marked as "Metric" or "Gate"

  Scenario: Admin adds and edits a metric
    When I choose "Add metric"
    Then a new metric is added
    And I can set its "Label", "Data source", "Hint" and thresholds per level
    And I can tick "gate" or remove it

  Scenario: Admin saves the metrics
    When I choose "Save growth engine"
    Then the button shows "Saving…" while saving
    And I see "Growth engine saved."
