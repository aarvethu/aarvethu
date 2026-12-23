@flow:COLL-SPONSOR-CANCEL @role:college @ui-verified
Feature: Cancel a sponsorship campaign
  As a college partner I want to cancel a campaign so that it stops appearing as a paid placement.

  Background:
    Given I am signed in as a college partner and I open the "Sponsorship" tab of the college console

  Scenario: College cancels a campaign
    When I choose "Cancel" on a campaign
    Then I see "Cancel campaign?"
    When I confirm, the campaign is cancelled
    And my college no longer appears as "Sponsored" for it

  Scenario: College keeps the campaign
    When I see "Cancel campaign?" and choose "Keep campaign"
    Then the dialog closes
    And the campaign continues unchanged

  Scenario: Cancelling fails
    Given the campaign cannot be cancelled
    Then I see the reason in a message
    And the campaign keeps its previous state
