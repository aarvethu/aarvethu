@flow:SUP-SPONSOR-REJECT @role:support @ui-verified
Feature: Reject a sponsorship campaign
  As a support user I want to reject a campaign that breaks the rules so that it never shows to students.

  Background:
    Given I am signed in as a support user and I open the "Sponsor Campaigns" tab of the support console

  Scenario: Support user rejects a campaign
    When I choose "Reject" on a campaign awaiting review
    Then the campaign becomes rejected

  Scenario: Rejecting fails
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the campaign stays awaiting review

  Scenario: Campaign already approved
    Given the campaign is already approved
    Then "Reject" is not offered for it
