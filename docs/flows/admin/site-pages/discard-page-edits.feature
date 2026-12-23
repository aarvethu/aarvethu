@flow:ADM-SITE-DISCARD @role:admin @ui-verified
Feature: Discard site page edits
  As a Super Admin I want to discard my unsaved edits so that I can start again from the published text.

  Background:
    Given I am signed in as a Super Admin and I open the "Privacy Notice" tab of the Admin console

  Scenario: Admin discards edits
    Given I have changed the page so it shows "Unsaved changes"
    When I choose "Discard changes"
    Then I see "Draft discarded."
    And the canvas shows the published text again

  Scenario: No edits to discard
    Given I have not changed the page
    Then "Discard changes" is not offered
