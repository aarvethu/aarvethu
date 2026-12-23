@flow:COLL-SPONSOR-PAUSE @role:college @ui-verified
Feature: Pause a sponsorship campaign
  As a college partner I want to pause a campaign so that it stops billing me while I review it.

  Background:
    Given I am signed in as a college partner and I open the "Sponsorship" tab of the college console

  Scenario: College pauses a campaign
    When I choose "Pause" on an active campaign
    Then the campaign stops running
    And its status shows it is paused

  Scenario: Pausing fails
    Given the campaign cannot be paused
    Then I see the reason in a message
    And the campaign keeps running

  Scenario: Campaign is already paused
    Then the campaign offers "Resume" instead of "Pause"
